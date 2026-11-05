// The mark is a 2 x 2 sheet printed in the four process inks: cyan, magenta,
// yellow and key (black). Key follows the ink colour so it works in dark mode.
export function LogoMark({ size = 22, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="2" y="2" width="9.25" height="9.25" rx="1.5" fill="#00a0dc" />
      <rect x="12.75" y="2" width="9.25" height="9.25" rx="1.5" fill="#e4007c" />
      <rect x="2" y="12.75" width="9.25" height="9.25" rx="1.5" fill="#ffd200" />
      <rect x="12.75" y="12.75" width="9.25" height="9.25" rx="1.5" fill="rgb(var(--ink))" />
    </svg>
  );
}

export function Logo({ className = '', size = 22 }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <LogoMark size={size} />
      <span className="text-[17px] font-semibold tracking-[-0.02em] text-ink" style={{ fontStretch: '92%' }}>
        Snapsheet
      </span>
    </span>
  );
}
