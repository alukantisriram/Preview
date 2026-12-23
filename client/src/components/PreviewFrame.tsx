import { memo, useEffect, useRef, useState, type ReactNode } from 'react';
import { RotateCw } from 'lucide-react';
import { WebContainer, WebContainerProcess } from '@webcontainer/api';
import { type InstallStatus } from '../pages/Builder';

interface PreviewFrameProps {
  webContainer: WebContainer;
  installStatus: InstallStatus;
}

export const PreviewFrame = memo(function PreviewFrame({ webContainer, installStatus }: PreviewFrameProps) {
  const [url, setUrl] = useState('');
  const [port, setPort] = useState<number | null>(null);
  const [devError, setDevError] = useState('');
  // Bumped by the reload button: re-keys the iframe so it reloads the dev server page.
  const [reloadKey, setReloadKey] = useState(0);
  // The single running `npm run dev` process; cleared before kill() so its exit
  // isn't reported as a crash.
  const devProcessRef = useRef<WebContainerProcess | null>(null);

  function stopDevServer() {
    const devProcess = devProcessRef.current;
    devProcessRef.current = null;
    devProcess?.kill();
  }

  // One listener per container; `on` returns its unsubscribe function.
  useEffect(
    () =>
      webContainer.on('server-ready', (serverPort, serverUrl) => {
        setPort(serverPort);
        setUrl(serverUrl);
      }),
    [webContainer]
  );

  useEffect(() => stopDevServer, []);

  // Dependencies are being reinstalled: stop the old server so it restarts with them.
  useEffect(() => {
    if (installStatus === 'installing') {
      stopDevServer();
      setUrl('');
      setDevError('');
    }
  }, [installStatus]);

  useEffect(() => {
    if (installStatus !== 'ready' || devError || devProcessRef.current) return;
    let cancelled = false;

    (async () => {
      try {
        const devProcess = await webContainer.spawn('npm', ['run', 'dev']);
        if (cancelled) {
          devProcess.kill();
          return;
        }
        devProcessRef.current = devProcess;

        devProcess.output.pipeTo(
          new WritableStream({
            write(chunk) {
              if (import.meta.env.DEV) console.log('[dev server]', chunk);
            },
          })
        );

        devProcess.exit.then((code) => {
          if (devProcessRef.current !== devProcess) return; // stopped on purpose
          devProcessRef.current = null;
          setUrl('');
          setDevError(`Dev server exited unexpectedly (code ${code}). Check the console.`);
        });
      } catch (err) {
        if (cancelled) return;
        console.error('[PreviewFrame] Failed to start dev server:', err);
        setDevError('Failed to start the preview server. Check the console.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [installStatus, webContainer, devError]);

  if (devError) {
    return (
      <PreviewMessage>
        <p className="label-mono" style={{ color: 'var(--danger)' }}>{devError}</p>
        <button
          onClick={() => setDevError('')}
          className="label-mono px-3.5 py-2 border border-white/30 text-white hover:border-white transition-colors"
        >
          Retry
        </button>
      </PreviewMessage>
    );
  }

  if (installStatus === 'idle') {
    return (
      <PreviewMessage>
        <span className="label-mono text-white/45">Waiting for files to be generated…</span>
      </PreviewMessage>
    );
  }

  if (installStatus === 'error') {
    return (
      <PreviewMessage>
        <p className="label-mono" style={{ color: 'var(--danger)' }}>Dependency installation failed</p>
        <p className="text-xs text-white/45">Check the browser console for details.</p>
      </PreviewMessage>
    );
  }

  if (installStatus === 'installing') {
    return (
      <PreviewMessage>
        <div className="accent-spinner" />
        <span className="label-mono text-white/70">Installing dependencies…</span>
        <span className="text-xs text-white/45 max-w-[260px]">
          This runs in the background — browse the code while you wait
        </span>
      </PreviewMessage>
    );
  }

  if (!url) {
    return (
      <PreviewMessage>
        <div className="accent-spinner" />
        <span className="label-mono text-white/70">Starting dev server…</span>
      </PreviewMessage>
    );
  }

  return (
    <div className="h-full flex flex-col border border-white/[0.14]">
      <div className="h-10 flex-shrink-0 px-3 flex items-center gap-3 border-b border-white/[0.1] bg-[var(--bg-surface)]">
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          className="p-1 text-white/60 hover:text-white transition-colors"
          title="Reload preview"
          aria-label="Reload preview"
        >
          <RotateCw className="w-3.5 h-3.5" strokeWidth={1.6} />
        </button>
        <div className="h-[26px] flex-1 max-w-[360px] px-3 flex items-center border border-white/[0.16] font-mono text-[11px] tracking-[0.04em]">
          <span className="text-white/45">localhost{port ? `:${port}` : ''}</span>
          <span className="text-white/80">/</span>
        </div>
        <span className="ml-auto flex items-center gap-2">
          <span className="pulse-dot" />
          <span className="label-mono text-white/70">Running</span>
        </span>
      </div>
      <iframe
        key={reloadKey}
        src={url}
        className="flex-1 w-full block bg-white"
        style={{ border: 'none' }}
        title="Live preview"
      />
    </div>
  );
});

function PreviewMessage({ children }: { children: ReactNode }) {
  return (
    <div className="h-full flex flex-col items-center justify-center gap-3 text-center px-6 fade-up">{children}</div>
  );
}
