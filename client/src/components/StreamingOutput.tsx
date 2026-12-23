import { StreamingTextStore, useStreamingText } from '../utils/streamingText';

// Tail of the response being generated, with a blinking cursor.
export function StreamingOutput({ store }: { store: StreamingTextStore }) {
  const text = useStreamingText(store);
  if (!text) return null;

  return (
    <div className="mx-5 my-4 p-3.5 border border-dashed border-white/[0.16] fade-up">
      <div className="flex items-center justify-between">
        <span className="label-mono text-white/70">Streaming</span>
        <span className="label-mono text-white/45">{text.length.toLocaleString()} chars</span>
      </div>
      <div
        className="mt-2.5 font-mono text-[11px] leading-[17px] text-white/50"
        style={{ maxHeight: 120, overflow: 'hidden', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}
      >
        {text.slice(-400)}
        <span
          className="caret-blink"
          style={{ display: 'inline-block', width: 6, height: '1em', background: 'var(--accent)', marginLeft: 2, verticalAlign: 'text-bottom' }}
        />
      </div>
    </div>
  );
}

export function StreamingCharCount({ store }: { store: StreamingTextStore }) {
  const text = useStreamingText(store);

  return (
    <div className="flex items-center gap-2.5 py-2">
      <div className="accent-spinner" style={{ width: 12, height: 12 }} />
      <span className="label-mono text-white/70">Generating — {text.length.toLocaleString()} chars</span>
    </div>
  );
}
