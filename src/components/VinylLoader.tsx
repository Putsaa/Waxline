export function MiniVinylSpinner({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`wax-loader-spin shrink-0 ${className}`}
    >
      <circle cx="12" cy="12" r="10.5" fill="#1a1613" />
      <circle
        cx="12"
        cy="12"
        r="7.8"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="0.9"
        strokeDasharray="10 6"
      />
      <circle
        cx="12"
        cy="12"
        r="5.6"
        stroke="rgba(255,255,255,0.12)"
        strokeWidth="0.7"
      />
      <circle cx="12" cy="12" r="3.8" fill="var(--accent)" />
      <circle cx="12" cy="12" r="1.2" fill="var(--bg)" />
    </svg>
  );
}

export function EqualizerBars({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex h-3.5 items-end gap-[3px] ${className}`}
    >
      <span className="wax-eq-bar h-full w-[3px] rounded-full bg-[var(--accent)]" />
      <span
        className="wax-eq-bar h-full w-[3px] rounded-full bg-[var(--accent)]"
        style={{ animationDelay: '0.18s' }}
      />
      <span
        className="wax-eq-bar h-full w-[3px] rounded-full bg-[var(--accent)]"
        style={{ animationDelay: '0.36s' }}
      />
    </span>
  );
}

export function CrateLoadingSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-4">
      <div className="flex items-center gap-3.5 rounded-2xl bg-[var(--surface)]/80 px-5 py-4">
        <MiniVinylSpinner className="h-9 w-9" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <p className="text-sm font-semibold text-[var(--text)] sm:text-base">
              Digging through the record crate...
            </p>
            <EqualizerBars />
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            Fetching official tracks and album artwork.
          </p>
        </div>
      </div>

      <div aria-hidden="true" className="grid gap-3 md:grid-cols-2">
        {Array.from({ length: 6 }).map((_, idx) => (
          <div
            key={idx}
            className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--surface)]/55 p-3"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3.5">
              <div className="wax-shimmer h-14 w-14 shrink-0 rounded-xl sm:h-16 sm:w-16" />
              <div className="min-w-0 flex-1 space-y-2">
                <div
                  className="wax-shimmer h-3.5 rounded-full"
                  style={{ width: idx % 2 === 0 ? '68%' : '54%' }}
                />
                <div
                  className="wax-shimmer h-2.5 rounded-full"
                  style={{ width: idx % 2 === 0 ? '44%' : '58%' }}
                />
              </div>
            </div>
            <div className="wax-shimmer hidden h-3 w-9 shrink-0 rounded-full sm:block" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function QueueLoadingSkeleton({
  label = 'Searching full catalog...',
  compact = false,
}: {
  label?: string;
  compact?: boolean;
}) {
  return (
    <div role="status" aria-live="polite" className={compact ? 'py-3' : 'space-y-3 py-2'}>
      <div className="flex items-center justify-center gap-2.5 py-1.5 text-xs font-medium text-[var(--text-muted)]">
        <MiniVinylSpinner className="h-4 w-4" />
        <span>{label}</span>
        <EqualizerBars className="h-3" />
      </div>

      {!compact && (
        <div aria-hidden="true" className="space-y-2 px-1">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div key={idx} className="flex items-center gap-3 rounded-xl p-2">
              <div className="wax-shimmer h-10 w-10 shrink-0 rounded-lg" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div
                  className="wax-shimmer h-3 rounded-full"
                  style={{ width: idx % 2 === 0 ? '62%' : '48%' }}
                />
                <div
                  className="wax-shimmer h-2.5 rounded-full"
                  style={{ width: idx % 2 === 0 ? '38%' : '46%' }}
                />
              </div>
              <div className="wax-shimmer h-2.5 w-8 shrink-0 rounded-full" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
