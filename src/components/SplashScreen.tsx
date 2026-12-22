import { useEffect, useState } from 'react';

interface SplashScreenProps {
  onDone?: () => void;
}

export function SplashScreen({ onDone }: SplashScreenProps) {
  const [phase, setPhase] = useState<'active' | 'exit' | 'gone'>(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return 'gone';
    }
    return 'active';
  });

  useEffect(() => {
    if (phase === 'gone') {
      onDone?.();
      return;
    }

    const exitTimer = window.setTimeout(() => {
      setPhase('exit');
    }, 1500);

    const doneTimer = window.setTimeout(() => {
      setPhase('gone');
      onDone?.();
    }, 1950);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
    // Run once on initial app launch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (phase === 'gone') return null;

  return (
    <div
      role="status"
      aria-label="Launching Waxline"
      onClick={() => {
        setPhase('exit');
        window.setTimeout(() => {
          setPhase('gone');
          onDone?.();
        }, 280);
      }}
      className={`fixed inset-0 z-[100] flex cursor-pointer flex-col items-center justify-center bg-[var(--bg)] transition-opacity duration-500 ${
        phase === 'exit' ? 'pointer-events-none opacity-0' : 'opacity-100'
      }`}
    >
      <div
        className={`flex flex-col items-center gap-5 transition-transform duration-500 ${
          phase === 'exit' ? 'scale-105' : 'scale-100'
        }`}
      >
        {/* Step 1: Waxline Vinyl Icon Mark appears first */}
        <svg
          viewBox="0 0 64 64"
          width="88"
          height="88"
          fill="none"
          aria-hidden="true"
          className="wax-splash-icon h-22 w-22 rounded-[22px] shadow-[0_22px_50px_rgba(23,20,18,0.22)]"
        >
          <rect width="64" height="64" rx="16" fill="#171412" />
          <circle
            cx="32"
            cy="32"
            r="20"
            stroke="#F8F4EC"
            strokeWidth="2.4"
            opacity="0.92"
            className="wax-splash-ring"
          />
          <circle
            cx="32"
            cy="32"
            r="13.5"
            stroke="#F8F4EC"
            strokeWidth="1.3"
            opacity="0.38"
          />
          <circle
            cx="32"
            cy="32"
            r="7.6"
            fill="#B83B14"
            className="wax-splash-label"
          />
          <path
            d="M8 32h13.5l3.5-8.5 5 17 4.5-11 3 2.5H56"
            stroke="#171412"
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M8 32h13.5l3.5-8.5 5 17 4.5-11 3 2.5H56"
            stroke="#F8F4EC"
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength="100"
            className="wax-splash-wave"
          />
        </svg>

        {/* Step 2: Waxline serif wordmark reveals after the icon */}
        <div className="wax-splash-wordmark overflow-hidden text-center">
          <span className="font-display block text-5xl font-bold leading-none tracking-[-0.02em] text-[var(--text)] sm:text-6xl">
            Wax<span className="italic text-[var(--accent)]">line</span>
          </span>
          <span className="mt-2 block text-[11px] font-semibold uppercase tracking-[0.26em] text-[var(--text-muted)]">
            Vinyl &amp; Synced Lyrics
          </span>
        </div>
      </div>
    </div>
  );
}
