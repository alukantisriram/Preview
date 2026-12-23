export function Loader() {
  return (
    <div className="flex items-center gap-2.5 py-2 w-full">
      <div className="accent-spinner" style={{ width: 12, height: 12 }} />
      <span className="label-mono text-white/70">Working on it…</span>
    </div>
  );
}
