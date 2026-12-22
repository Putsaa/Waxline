import { useEffect } from 'react';
import type { MusicTrack } from '../services/musicApi';
import { CloseIcon } from './Icons';

interface QueueDrawerProps {
  open: boolean;
  queueTracks: MusicTrack[];
  activeTrackId: string | null;
  queueLabel: string;
  isPlaying: boolean;
  shuffle: boolean;
  onSelectTrack: (track: MusicTrack) => void;
  onClose: () => void;
}

function formatMinSec(sec: number): string {
  if (!sec || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function QueueDrawer({
  open,
  queueTracks,
  activeTrackId,
  queueLabel,
  isPlaying,
  shuffle,
  onSelectTrack,
  onClose,
}: QueueDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  const activeIdx = activeTrackId
    ? queueTracks.findIndex((t) => t.id === activeTrackId)
    : -1;
  const currentTrack = activeIdx >= 0 ? queueTracks[activeIdx] : null;
  const upcomingTracks =
    activeIdx >= 0
      ? [...queueTracks.slice(activeIdx + 1), ...queueTracks.slice(0, activeIdx)]
      : queueTracks;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Up next queue"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-end sm:justify-end sm:p-5 sm:pb-24"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[75vh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-[var(--bg)] shadow-2xl">
        <div className="flex items-center justify-between gap-3 bg-[var(--surface)] px-5 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-semibold text-[var(--text)]">
              Up Next Queue
            </h2>
            <p className="truncate text-xs text-[var(--text-muted)]">
              {queueLabel} · {queueTracks.length} track{queueTracks.length === 1 ? '' : 's'}
              {shuffle ? ' · Shuffle on' : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close queue"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg)] text-[var(--text)]"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {currentTrack && (
            <div className="mb-4">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                {isPlaying ? 'Now Playing' : 'Cued'}
              </p>
              <div className="flex items-center gap-3 rounded-2xl bg-[var(--surface)] p-2.5">
                <img
                  src={currentTrack.thumbnailUrl || currentTrack.artworkUrl}
                  alt=""
                  width={44}
                  height={44}
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                      e.currentTarget.src = '/assets/midnight-kissa.jpg';
                    }
                  }}
                  className="h-11 w-11 shrink-0 rounded-lg object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--accent)]">
                    {currentTrack.title}
                  </p>
                  <p className="truncate text-xs text-[var(--text-muted)]">
                    {currentTrack.artist}
                  </p>
                </div>
                <span className="shrink-0 pr-1 text-xs font-medium text-[var(--text-muted)] tabular-nums">
                  {currentTrack.isFullTrack ? formatMinSec(currentTrack.fullDurationSec) : '30s'}
                </span>
              </div>
            </div>
          )}

          {upcomingTracks.length === 0 ? (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">
              No upcoming tracks in this queue.
            </p>
          ) : (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Next in list ({upcomingTracks.length})
              </p>
              <ul className="space-y-1.5">
                {upcomingTracks.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onSelectTrack(item)}
                      className="flex w-full items-center gap-3 rounded-xl p-2 text-left transition hover:bg-[var(--surface)]"
                    >
                      <img
                        src={item.thumbnailUrl || item.artworkUrl}
                        alt=""
                        width={40}
                        height={40}
                        onError={(e) => {
                          if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                            e.currentTarget.src = '/assets/midnight-kissa.jpg';
                          }
                        }}
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-[var(--text)]">
                          {item.title}
                        </span>
                        <span className="block truncate text-xs text-[var(--text-muted)]">
                          {item.artist}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs text-[var(--text-muted)] tabular-nums">
                        {item.isFullTrack ? formatMinSec(item.fullDurationSec) : '30s'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
