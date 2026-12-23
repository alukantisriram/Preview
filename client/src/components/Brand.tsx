// Isometric wireframe cube mark + PREVIEWLY wordmark.
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 30 30" fill="none" aria-hidden="true">
      <path d="M15 2.5 27 9.25v11.5L15 27.5 3 20.75V9.25Z" stroke="currentColor" strokeWidth="1.2" />
      <path d="M3 9.25 15 16l12-6.75M15 16v11.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M9 5.9 21 12.6v11.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.2" />
    </svg>
  );
}

export function Wordmark({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <span className="flex flex-col gap-0.5">
      <span className="text-[15px] leading-[18px] font-bold tracking-[0.22em]">PREVIEWLY</span>
      {subtitle && (
        <span className="font-mono text-[8px] leading-[10px] tracking-[0.34em] uppercase text-white/50">
          AI App Builder
        </span>
      )}
    </span>
  );
}
