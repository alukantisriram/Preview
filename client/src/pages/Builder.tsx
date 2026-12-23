import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, Navigate, Link } from 'react-router-dom';
import type { WebContainer } from '@webcontainer/api';
import { StepsList } from '../components/StepsList';
import { FileExplorer } from '../components/FileExplorer';
import { TabView } from '../components/TabView';
import { CodeEditor } from '../components/CodeEditor';
import { PreviewFrame } from '../components/PreviewFrame';
import { Step, FileItem, StepType } from '../types';
import { API_BASE_URL, USE_TEST_API, buildApiUrl, generationPath } from '../config';
import { parseXml, createStepStreamParser } from '../steps';
import { useWebContainer } from '../context/WebContainerContext';
import { Loader } from '../components/Loader';
import { buildFileTree, flattenFiles } from '../utils/fileTree';
import { syncFilesToContainer } from '../utils/syncFiles';
import { createStreamingTextStore } from '../utils/streamingText';
import { StreamingOutput, StreamingCharCount } from '../components/StreamingOutput';
import { ArrowUpRight } from 'lucide-react';
import { LogoMark } from '../components/Brand';

type LocationState = { prompt: string; prebuiltResponse?: string } | null;
type ChatMessage = { role: 'user' | 'assistant'; content: string };
type TemplateKind = 'react' | 'node';
type TemplatePayload = { kind: TemplateKind; prompts: string[]; uiPrompts: string[] };
type InitPayload = TemplatePayload & { response: string };
export type InstallStatus = 'idle' | 'installing' | 'ready' | 'error';

type StreamHandlers = {
  onTemplate?: (template: TemplatePayload) => void;
  onDelta?: (accumulated: string) => void;
};

function getApiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof TypeError && error.message.toLowerCase().includes('fetch'))
    return `Could not reach the backend at ${API_BASE_URL}. Start the server or update your API URL settings.`;
  if (error instanceof Error) return error.message;
  return fallback;
}

// POSTs to an SSE endpoint (`/build` or `/chat`) and resolves with the full response text.
async function streamFromApi(
  path: '/build' | '/chat',
  body: unknown,
  { onTemplate, onDelta }: StreamHandlers = {},
  signal?: AbortSignal
): Promise<string> {
  const response = await fetch(buildApiUrl(generationPath(path)), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok || !response.body) {
    // Vite's dev proxy answers 5xx with no body when the backend isn't running.
    let errMsg =
      response.status === 404
        ? `The backend API route was not found at ${API_BASE_URL}. Start the server or update your API URL settings.`
        : `Server error (${response.status}). Make sure the backend is running and reachable at ${API_BASE_URL}.`;
    try {
      const json = await response.json();
      if (json?.message) errMsg = json.message;
    } catch { /* swallow */ }
    throw new Error(errMsg);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullContent = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const parts = buffer.split('\n\n');
    buffer = parts.pop() ?? '';

    for (const part of parts) {
      if (!part.startsWith('data: ')) continue;
      try {
        const payload = JSON.parse(part.slice(6)) as
          | { template: TemplatePayload }
          | { delta: string }
          | { done: true; response: string }
          | { error: string };

        if ('error' in payload) throw new Error(payload.error);

        if ('template' in payload) {
          onTemplate?.(payload.template);
        } else if ('done' in payload) {
          fullContent = payload.response;
        } else {
          fullContent += payload.delta;
          onDelta?.(fullContent);
        }
      } catch (parseErr) {
        if (parseErr instanceof Error && parseErr.message !== 'Unexpected end of JSON input') {
          throw parseErr;
        }
      }
    }
  }

  return fullContent;
}

// ─── Initial build request, shared between mounts ─────────────────────────
// StrictMode mounts the Builder twice; both mounts subscribe to the same in-flight
// `/build` stream. A late subscriber is replayed the template and text received so far.
type InitStream = {
  template: TemplatePayload | null;
  text: string;
  listeners: Set<Required<StreamHandlers>>;
  controller: AbortController;
  result: Promise<InitPayload>;
};

const pendingInitRequests = new Map<string, InitStream>();

function startBuilderInit(key: string): InitStream {
  const stream: Omit<InitStream, 'result'> = {
    template: null,
    text: '',
    listeners: new Set(),
    controller: new AbortController(),
  };

  const result = streamFromApi('/build', { prompt: key }, {
    onTemplate: (template) => {
      stream.template = template;
      stream.listeners.forEach((l) => l.onTemplate(template));
    },
    onDelta: (text) => {
      stream.text = text;
      stream.listeners.forEach((l) => l.onDelta(text));
    },
  }, stream.controller.signal).then((response) => {
    if (!stream.template) throw new Error('The server did not return a project template.');
    return { ...stream.template, response };
  });

  return { ...stream, result };
}

function subscribeBuilderInit(prompt: string, handlers: Required<StreamHandlers>) {
  const key = prompt.trim();
  let stream = pendingInitRequests.get(key);

  if (!stream) {
    const created = startBuilderInit(key);
    stream = created;
    pendingInitRequests.set(key, created);
    created.result
      .finally(() => {
        if (pendingInitRequests.get(key) === created) pendingInitRequests.delete(key);
      })
      .catch(() => { /* handled by subscribers */ });
  }

  if (stream.template) handlers.onTemplate(stream.template);
  if (stream.text) handlers.onDelta(stream.text);
  stream.listeners.add(handlers);

  const subscribed = stream;
  return {
    result: subscribed.result,
    unsubscribe: () => {
      subscribed.listeners.delete(handlers);
      // Deferred so StrictMode's immediate re-subscribe keeps the request alive; once the
      // Builder is really gone, the fetch is aborted and the server stops generating.
      setTimeout(() => {
        if (subscribed.listeners.size === 0) subscribed.controller.abort();
      }, 0);
    },
  };
}

// Only dependency changes require a re-install; edits to name, scripts, etc. don't.
function dependencySignature(packageJson: string): string {
  try {
    const pkg = JSON.parse(packageJson);
    const sorted = (deps: Record<string, string> | undefined) =>
      Object.entries(deps ?? {}).sort(([a], [b]) => a.localeCompare(b));
    return JSON.stringify([sorted(pkg.dependencies), sorted(pkg.devDependencies)]);
  } catch {
    return packageJson;
  }
}

export function Builder() {
  const location = useLocation();
  const state = location.state as LocationState;

  if (!state?.prompt) return <Navigate to="/" replace />;

  return <BuilderWorkspace prompt={state.prompt} prebuiltResponse={state.prebuiltResponse} />;
}

function BuilderWorkspace({ prompt, prebuiltResponse }: { prompt: string; prebuiltResponse?: string }) {
  const [userPrompt, setUserPrompt] = useState('');
  // Only the user/assistant conversation; the server rebuilds the rest of the context
  // (system prompt, template guidance, current files) for each follow-up.
  const [llmMessages, setLlmMessages] = useState<ChatMessage[]>([]);
  const [templateKind, setTemplateKind] = useState<TemplateKind | null>(null);
  const [loading, setLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [templateSet, setTemplateSet] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [initAttempt, setInitAttempt] = useState(0);
  // Streamed text lives in an external store; Builder only tracks whether any has arrived.
  const [streamingStore] = useState(createStreamingTextStore);
  const [hasStreamingText, setHasStreamingText] = useState(false);

  const [currentStep, setCurrentStep] = useState(1);
  const [activeTab, setActiveTab] = useState<'code' | 'preview'>('code');
  const [selectedFile, setSelectedFile] = useState<FileItem | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [files, setFiles] = useState<FileItem[]>([]);

  const webcontainer = useWebContainer();
  const [installStatus, setInstallStatus] = useState<InstallStatus>('idle');
  // path → content of files already written; only changed files are re-written to
  // avoid triggering unnecessary Vite HMR cycles that cause a mid-reload blank screen.
  const writtenFilesRef = useRef<Map<string, string>>(new Map());
  const createdDirsRef = useRef<Set<string>>(new Set());
  // Container writes are serialized; npm install awaits this so package.json is on disk.
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const latestPkgJsonRef = useRef<string | null>(null);
  const installedSignatureRef = useRef<string | null>(null);
  const failedSignatureRef = useRef<string | null>(null);
  const installRunningRef = useRef(false);
  const chatAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => chatAbortRef.current?.abort(), []);

  const showStreamingText = useCallback(
    (text: string) => {
      streamingStore.set(text);
      setHasStreamingText(true);
    },
    [streamingStore]
  );

  const clearStreamingText = useCallback(() => {
    streamingStore.clear();
    setHasStreamingText(false);
  }, [streamingStore]);

  // Appends newly parsed steps (pending) after the current highest id.
  function appendSteps(newSteps: Step[]) {
    setSteps((prev) => {
      const highestId = prev.reduce((max, step) => Math.max(max, step.id), 0);
      return [
        ...prev,
        ...newSteps.map((x, index) => ({
          ...x,
          id: highestId + index + 1,
          status: 'pending' as const,
        })),
      ];
    });
  }

  const hasPendingFileSteps = steps.some(
    (s) => s.status === 'pending' && s.type === StepType.CreateFile
  );
  useEffect(() => {
    if (!hasPendingFileSteps) return;
    const { files: updatedFiles, changed } = buildFileTree(steps, files);
    if (changed) {
      // Only complete the steps applied here; more may have streamed in meanwhile.
      const appliedIds = new Set(steps.filter((s) => s.status === 'pending').map((s) => s.id));
      setFiles(updatedFiles);
      setSteps((prev) =>
        prev.map((s) => (appliedIds.has(s.id) ? { ...s, status: 'completed' as const } : s))
      );
    }
  }, [steps]);

  useEffect(() => {
    if (!webcontainer || files.length === 0) return;

    const snapshot = files;
    writeQueueRef.current = writeQueueRef.current
      .then(() =>
        syncFilesToContainer(webcontainer, snapshot, writtenFilesRef.current, createdDirsRef.current)
      )
      .catch((err) => console.error('[Builder] Failed to write files to WebContainer:', err));
  }, [files, webcontainer]);

  const packageJsonFile = files.find((f) => f.type === 'file' && f.name === 'package.json');
  const packageJsonContent = packageJsonFile?.content ?? null;

  // Installs until the installed dependencies match the latest package.json. If the LLM
  // changes dependencies while an install is running, another install follows it.
  async function runPendingInstalls(container: WebContainer) {
    if (installRunningRef.current) return;
    installRunningRef.current = true;

    try {
      while (latestPkgJsonRef.current) {
        const signature = dependencySignature(latestPkgJsonRef.current);
        if (signature === installedSignatureRef.current) {
          setInstallStatus('ready');
          return;
        }
        if (signature === failedSignatureRef.current) return;

        setInstallStatus('installing');
        await writeQueueRef.current;

        const installProcess = await container.spawn('npm', [
          'install',
          '--prefer-offline',
          '--no-audit',
          '--no-fund',
        ]);
        installProcess.output.pipeTo(
          new WritableStream({
            write(chunk) {
              if (import.meta.env.DEV) console.log('[npm install]', chunk);
            },
          })
        );

        const exitCode = await installProcess.exit;
        if (exitCode !== 0) {
          console.error(`[Builder] npm install exited with code ${exitCode}.`);
          failedSignatureRef.current = signature;
          setInstallStatus('error');
          return;
        }
        installedSignatureRef.current = signature;
      }
    } catch (err) {
      console.error('[Builder] npm install failed:', err);
      setInstallStatus('error');
    } finally {
      installRunningRef.current = false;
    }
  }

  useEffect(() => {
    latestPkgJsonRef.current = packageJsonContent;
    if (!webcontainer || !packageJsonContent) return;
    void runPendingInstalls(webcontainer);
  },[webcontainer, packageJsonContent]);

  useEffect(() => {
    installedSignatureRef.current = null;
    failedSignatureRef.current = null;
    writtenFilesRef.current = new Map();
    createdDirsRef.current = new Set();
    setInstallStatus('idle');
  }, [prompt]);

  async function handleSendMessage() {
    if (!userPrompt.trim() || prebuiltResponse) return;

    const newMessage: ChatMessage = { role: 'user', content: userPrompt };
    setErrorMessage('');
    setLoading(true);
    clearStreamingText();

    const pushStreamed = createStepStreamParser(appendSteps);
    const controller = new AbortController();
    chatAbortRef.current = controller;

    try {
      const fullContent = await streamFromApi(
        '/chat',
        {
          messages: [...llmMessages, newMessage],
          template: templateKind,
          files: flattenFiles(files).map(([path, content]) => ({ path: path.slice(1), content })),
        },
        {
          onDelta: (accumulated) => {
            showStreamingText(accumulated);
            pushStreamed(accumulated);
          },
        },
        controller.signal
      );

      pushStreamed(fullContent, true);
      clearStreamingText();
      const assistantMessage: ChatMessage = { role: 'assistant', content: fullContent };
      setLlmMessages((prev) => [...prev, newMessage, assistantMessage]);
      setUserPrompt('');
    } catch (error) {
      if (controller.signal.aborted) return;
      setErrorMessage(getApiErrorMessage(error, 'Unable to send your message right now.'));
    } finally {
      setLoading(false);
      clearStreamingText();
    }
  }

  useEffect(() => {
    if (prebuiltResponse && prebuiltResponse.trim().length > 0) {
      setTemplateSet(true);
      setIsInitializing(false);
      setErrorMessage('');
      setSteps(parseXml(prebuiltResponse).map((x: Step) => ({ ...x, status: 'pending' as const })));
      setLlmMessages([{ role: 'assistant', content: prebuiltResponse }]);
      return;
    }

    let active = true;

    setCurrentStep(1);
    setSelectedFile(null);
    setFiles([]);
    setSteps([]);
    setTemplateSet(false);
    setErrorMessage('');
    clearStreamingText();
    setIsInitializing(true);

    // Generated files are applied as each <boltAction> finishes streaming.
    const pushStreamed = createStepStreamParser((newSteps) => {
      if (active) appendSteps(newSteps);
    });

    const { result, unsubscribe } = subscribeBuilderInit(prompt, {
      // The template arrives before any generated code, so the starter files are
      // mounted (and npm install starts) while the LLM is still generating.
      onTemplate: ({ kind, uiPrompts }) => {
        if (!active) return;
        setTemplateKind(kind);
        setSteps(parseXml(uiPrompts[0]).map((x: Step) => ({ ...x, status: 'pending' as const })));
      },
      onDelta: (text) => {
        if (!active) return;
        showStreamingText(text);
        pushStreamed(text);
      },
    });

    void result
      .then(({ response }) => {
        if (!active) return;

        pushStreamed(response, true);
        setTemplateSet(true);
        setLlmMessages([
          { role: 'user', content: prompt },
          { role: 'assistant', content: response },
        ]);
      })
      .catch((error) => {
        if (!active) return;
        setErrorMessage(getApiErrorMessage(error, 'Unable to initialize the builder right now.'));
      })
      .finally(() => {
        if (active) {
          setIsInitializing(false);
          clearStreamingText();
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [prebuiltResponse, prompt, initAttempt, showStreamingText, clearStreamingText]);

  const canSend = !prebuiltResponse && !!userPrompt.trim() && !loading;
  const selectedPathParts = selectedFile ? selectedFile.path.split('/').filter(Boolean) : [];

  return (
    <div
      // Fixed viewport height (not min-h) so the panes' h-full resolves and the editor /
      // preview fill the window; each pane scrolls internally.
      className="h-screen flex flex-col relative overflow-hidden"
      style={{ background: 'var(--bg-base)' }}
    >
      <header className="h-14 flex-shrink-0 px-5 flex items-center justify-between gap-4 z-10 border-b border-white/10">
        <div className="flex items-center min-w-0">
          <Link to="/" className="flex items-center gap-2.5 text-white flex-shrink-0" title="Back to home">
            <LogoMark size={24} />
            <span className="text-[13px] leading-4 font-bold tracking-[0.22em]">PREVIEWLY</span>
          </Link>
          <span className="w-px h-6 mx-[18px] flex-shrink-0 bg-white/[0.14]" />
          <span className="hidden sm:block label-mono text-white/45 mr-3 flex-shrink-0">Project</span>
          <span
            className="hidden sm:block text-[13px] leading-[18px] text-white/85 truncate"
            style={{ maxWidth: 420 }}
            title={prompt}
          >
            {prompt}
          </span>
          {USE_TEST_API && (
            <span
              className="ml-3.5 flex-shrink-0 label-mono text-[9px] px-2 py-[5px] border border-white/30 text-white"
              title="Responses are replayed from server/fixtures instead of calling OpenAI"
            >
              Test API
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 flex-shrink-0">
          {installStatus !== 'idle' && <InstallBadge status={installStatus} />}
          <Link
            to="/"
            className="flex items-center gap-2.5 px-3.5 py-2.5 border border-white/30 hover:border-white transition-colors label-mono text-white"
          >
            New build
            <ArrowUpRight className="w-3 h-3" strokeWidth={2} />
          </Link>
        </div>
      </header>

      <div className="flex-1 overflow-hidden z-10">
        <div
          className="h-full grid"
          style={{
            gridTemplateColumns: '340px 240px 1fr',
            gap: '1px',
            background: 'var(--border-subtle)',
          }}
        >
          <aside className="flex flex-col overflow-hidden" style={{ background: 'var(--bg-base)' }}>
            <div className="flex-1 overflow-auto custom-scrollbar">
              <StepsList
                steps={steps}
                currentStep={currentStep}
                onStepClick={setCurrentStep}
              />

              {(isInitializing || loading) && <StreamingOutput store={streamingStore} />}
            </div>

            <div className="px-5 pt-[18px] pb-5 flex-shrink-0 border-t border-white/10">
              {errorMessage && (
                <div
                  className="mb-4 px-3.5 py-3 border fade-up"
                  style={{ borderColor: 'rgba(255,90,82,0.4)', background: 'var(--danger-dim)' }}
                >
                  <span className="label-mono" style={{ color: 'var(--danger)' }}>Error</span>
                  <p className="mt-1.5 text-xs leading-relaxed" style={{ color: '#ffb4ae' }}>{errorMessage}</p>
                  {!templateSet && (
                    <button
                      onClick={() => setInitAttempt((a) => a + 1)}
                      className="mt-3 label-mono px-3 py-1.5 border border-white/30 text-white hover:border-white transition-colors"
                    >
                      Retry
                    </button>
                  )}
                </div>
              )}

              {(isInitializing || loading) && !hasStreamingText && <Loader />}
              {(isInitializing || loading) && hasStreamingText && (
                <StreamingCharCount store={streamingStore} />
              )}

              {!isInitializing && templateSet && (
                <div className="flex flex-col fade-up">
                  <span className="label-mono text-white/45">02 / Iterate</span>
                  <textarea
                    value={userPrompt}
                    onChange={(e) => setUserPrompt(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) handleSendMessage();
                    }}
                    className="mt-3.5 w-full resize-none bg-transparent px-3.5 py-3 text-[13px] leading-5 text-white outline-none border border-white/[0.18] focus:border-white/60 placeholder:text-white/40 transition-colors duration-200 disabled:opacity-50"
                    style={{ minHeight: 96 }}
                    placeholder="Ask for a change or new feature…"
                    disabled={!!prebuiltResponse || loading}
                  />
                  <div className="mt-3 flex items-center justify-between">
                    <span className="label-mono text-white/45">⌘ + Enter</span>
                    <button
                      disabled={!canSend}
                      onClick={handleSendMessage}
                      className={`h-10 flex items-stretch border transition-colors duration-200 ${
                        canSend ? 'border-white bg-white text-black hover:bg-white/85' : 'border-white/30 text-white/40 cursor-not-allowed'
                      }`}
                    >
                      <span className="px-4 flex items-center label-mono">Send</span>
                      <span className={`w-10 flex items-center justify-center border-l ${canSend ? 'border-black/15' : 'border-white/30'}`}>
                        <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </aside>

          <div className="overflow-hidden" style={{ background: 'var(--bg-base)' }}>
            <FileExplorer files={files} selectedPath={selectedFile?.path} onFileSelect={setSelectedFile} />
          </div>

          <div className="flex flex-col overflow-hidden" style={{ background: 'var(--bg-base)' }}>
            <div className="h-12 flex-shrink-0 flex items-stretch justify-between border-b border-white/10">
              <TabView activeTab={activeTab} onTabChange={setActiveTab} />
              {activeTab === 'code' && selectedPathParts.length > 0 && (
                <div className="px-5 flex items-center gap-2.5 min-w-0 overflow-hidden" title={selectedFile?.path}>
                  {selectedPathParts.map((part, i) => (
                    <span
                      key={i}
                      className={`label-mono whitespace-nowrap ${i === selectedPathParts.length - 1 ? 'text-white' : 'text-white/45'}`}
                    >
                      {i > 0 && <span className="text-white/30 mr-2.5">/</span>}
                      {part}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex-1 overflow-hidden">
              {/* Both panes stay mounted (the inactive one is hidden) so switching tabs
                  doesn't re-create Monaco, reload the iframe or restart the dev server. */}
              <div className={activeTab === 'code' ? 'h-full' : 'hidden'}>
                <CodeEditor file={selectedFile} />
              </div>
              <div className={activeTab === 'preview' ? 'h-full p-4' : 'hidden'}>
                {webcontainer ? (
                  <PreviewFrame webContainer={webcontainer} installStatus={installStatus} />
                ) : (
                  <div className="h-full flex flex-col items-center justify-center gap-3 fade-up">
                    <div className="accent-spinner" />
                    <span className="label-mono text-white/70">Booting WebContainer…</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function InstallBadge({ status }: { status: InstallStatus }) {
  const isError = status === 'error';
  return (
    <div
      className="flex items-center gap-2 px-3 py-[7px] border"
      style={{ borderColor: isError ? 'rgba(255,90,82,0.5)' : 'rgba(255,255,255,0.16)' }}
    >
      {status === 'installing' && <span className="accent-spinner" style={{ width: 10, height: 10 }} />}
      {status === 'ready' && <span className="w-1.5 h-1.5 bg-white" />}
      {isError && <span className="w-1.5 h-1.5" style={{ background: 'var(--danger)' }} />}
      <span
        className="label-mono"
        style={{ color: isError ? 'var(--danger)' : status === 'ready' ? '#fff' : 'var(--text-secondary)' }}
      >
        {status === 'installing' ? 'Installing deps' : status === 'ready' ? 'Ready' : 'Install failed'}
      </span>
    </div>
  );
}
