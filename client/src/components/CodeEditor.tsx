import { memo } from 'react';
import Editor, { type Monaco, type OnMount } from '@monaco-editor/react';
import { FileItem } from '../types';

interface CodeEditorProps {
  file: FileItem | null;
}

const LANGUAGE_BY_EXTENSION: Record<string, string> = {
  ts: 'typescript',
  tsx: 'typescript',
  js: 'javascript',
  jsx: 'javascript',
  mjs: 'javascript',
  cjs: 'javascript',
  json: 'json',
  css: 'css',
  scss: 'scss',
  less: 'less',
  html: 'html',
  md: 'markdown',
  svg: 'xml',
  xml: 'xml',
  yml: 'yaml',
  yaml: 'yaml',
  sh: 'shell',
  py: 'python',
};

function languageFor(path: string) {
  const extension = path.split('.').pop()?.toLowerCase() ?? '';
  return LANGUAGE_BY_EXTENSION[extension] ?? 'plaintext';
}

// Module-level so the editor doesn't receive a new options object on every render.
const EDITOR_OPTIONS = {
  readOnly: true,
  minimap: { enabled: false },
  fontFamily: "'JetBrains Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: 13,
  lineHeight: 22,
  padding: { top: 14 },
  wordWrap: 'on' as const,
  scrollBeyondLastLine: false,
  // Monochrome theme: no rainbow brackets.
  bracketPairColorization: { enabled: false },
  // The editor lives in a pane that is hidden while the Preview tab is active.
  automaticLayout: true,
};

const THEME_NAME = 'previewly-mono';

// Monochrome theme matching the app: white keywords, grey strings, dim punctuation.
function defineTheme(monaco: Monaco) {
  monaco.editor.defineTheme(THEME_NAME, {
    base: 'vs-dark',
    inherit: true,
    rules: [
      { token: '', foreground: 'C8C8C8' },
      { token: 'keyword', foreground: 'FFFFFF', fontStyle: 'bold' },
      { token: 'string', foreground: '8F8F8F' },
      { token: 'comment', foreground: '5C5C5C', fontStyle: 'italic' },
      { token: 'number', foreground: 'FFFFFF' },
      { token: 'type', foreground: 'E5E5E5' },
      { token: 'type.identifier', foreground: 'E5E5E5' },
      { token: 'delimiter', foreground: '6E6E6E' },
      { token: 'tag', foreground: 'FFFFFF' },
      { token: 'attribute.name', foreground: '9A9A9A' },
      { token: 'attribute.value', foreground: '8F8F8F' },
    ],
    colors: {
      'editor.background': '#000000',
      'editor.foreground': '#C8C8C8',
      'editor.lineHighlightBackground': '#0B0B0B',
      'editor.lineHighlightBorder': '#0B0B0B',
      'editorLineNumber.foreground': '#3A3A3A',
      'editorLineNumber.activeForeground': '#CCCCCC',
      'editorGutter.background': '#000000',
      'editor.selectionBackground': '#FFFFFF26',
      'editor.inactiveSelectionBackground': '#FFFFFF14',
      'editorCursor.foreground': '#FFFFFF',
      'editorWidget.background': '#0B0B0B',
      'editorWidget.border': '#FFFFFF3D',
      'scrollbarSlider.background': '#FFFFFF1F',
      'scrollbarSlider.hoverBackground': '#FFFFFF33',
      'scrollbarSlider.activeBackground': '#FFFFFF47',
    },
  });
}

const EDITOR_LOADING = <div className="accent-spinner" style={{ width: 16, height: 16 }} />;

// Monaco measures glyphs on mount; re-measure once the self-hosted mono font has loaded.
const handleMount: OnMount = (_editor, monaco) => {
  void document.fonts.ready.then(() => monaco.editor.remeasureFonts());
};

export const CodeEditor = memo(function CodeEditor({ file }: CodeEditorProps) {
  if (!file) {
    return (
      <div className="h-full flex items-center justify-center label-mono text-white/45">
        Select a file to view its contents
      </div>
    );
  }

  return (
    <Editor
      height="100%"
      // One Monaco model per path: switching files reuses models instead of re-tokenizing.
      path={file.path}
      language={languageFor(file.path)}
      beforeMount={defineTheme}
      onMount={handleMount}
      theme={THEME_NAME}
      loading={EDITOR_LOADING}
      value={file.content || ''}
      options={EDITOR_OPTIONS}
    />
  );
});
