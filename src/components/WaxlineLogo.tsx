interface WaxlineLogoProps {
  className?: string;
  size?: 'sm' | 'md';
}

export function WaxlineLogo({ className = '', size = 'md' }: WaxlineLogoProps) {
  const iconSize = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const textSize = size === 'sm' ? 'text-xl' : 'text-2xl';

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className={`${iconSize} shrink-0`}
      >
        <rect width="64" height="64" rx="16" className="fill-[var(--text)]" />
        <circle
          cx="32"
          cy="32"
          r="20"
          strokeWidth="2.4"
          className="stroke-[var(--bg)]"
          opacity="0.92"
        />
        <circle
          cx="32"
          cy="32"
          r="13.5"
          strokeWidth="1.3"
          className="stroke-[var(--bg)]"
          opacity="0.38"
        />
        <circle cx="32" cy="32" r="7.6" className="fill-[var(--accent)]" />
        <path
          d="M8 32h13.5l3.5-8.5 5 17 4.5-11 3 2.5H56"
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-[var(--text)]"
        />
        <path
          d="M8 32h13.5l3.5-8.5 5 17 4.5-11 3 2.5H56"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-[var(--bg)]"
        />
      </svg>

      <span
        className={`font-display ${textSize} font-bold leading-none tracking-tight text-[var(--text)]`}
      >
        Wax<span className="italic text-[var(--accent)]">line</span>
      </span>
    </span>
  );
}
