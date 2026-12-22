import { useEffect, useMemo, useState } from 'react';
import { fetchSearchSuggestions, type MusicTrack } from '../services/musicApi';
import { CloseIcon, SearchIcon, ShuffleIcon } from './Icons';

interface QueueDrawerProps {
  open: boolean;
  queueTracks: MusicTrack[];
  activeTrackId: string | null;
  queueLabel: string;
  isPlaying: boolean;
  shuffle: boolean;
  onToggleShuffle: () => void;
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
  onToggleShuffle,
  onSelectTrack,
  onClose,
}: QueueDrawerProps) {
  const [query, setQuery] = useState('');
  const [onlineMatches, setOnlineMatches] = useState<MusicTrack[]>([]);
  const [searchingOnline, setSearchingOnline] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setOnlineMatches([]);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  useEffect(() => {
    if (!open) return;
    const clean = query.trim();
    if (clean.length < 2) {
      setOnlineMatches([]);
      setSearchingOnline(false);
      return;
    }
    const controller = new AbortController();
    setSearchingOnline(true);
    const timer = window.setTimeout(() => {
      fetchSearchSuggestions(clean, controller.signal)
        .then((items) => {
          if (!controller.signal.aborted) {
            setOnlineMatches(items);
            setSearchingOnline(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) setSearchingOnline(false);
        });
    }, 280);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, query]);

  const activeIdx = activeTrackId
    ? queueTracks.findIndex((t) => t.id === activeTrackId)
    : -1;
  const currentTrack = activeIdx >= 0 ? queueTracks[activeIdx] : null;

  const upcomingTracks = useMemo(() => {
    const raw =
      activeIdx >= 0
        ? [...queueTracks.slice(activeIdx + 1), ...queueTracks.slice(0, activeIdx)]
        : queueTracks;

    if (!shuffle || raw.length <= 2) return raw;

    // Interleave tracks across distinct artists when shuffle is active
    const buckets = new Map<string, MusicTrack[]>();
    for (const track of raw) {
      const artistKey = (track.artist.split(/[,&]/)[0] || track.artist).toLowerCase().trim();
      const list = buckets.get(artistKey) || [];
      list.push(track);
      buckets.set(artistKey, list);
    }
    const mixed: MusicTrack[] = [];
    const groups = Array.from(buckets.values());
    let added = true;
    while (added) {
      added = false;
      for (const group of groups) {
        const next = group.shift();
        if (next) {
          mixed.push(next);
          added = true;
        }
      }
    }
    return mixed;
  }, [activeIdx, queueTracks, shuffle]);

  const qNorm = query.trim().toLowerCase();
  const filteredQueue = qNorm
    ? upcomingTracks.filter(
        (t) =>
          t.title.toLowerCase().includes(qNorm) ||
          t.artist.toLowerCase().includes(qNorm) ||
          t.album.toLowerCase().includes(qNorm)
      )
    : upcomingTracks;

  const queueIds = new Set(queueTracks.map((t) => t.id));
  const extraOnline = qNorm
    ? onlineMatches.filter((t) => !queueIds.has(t.id))
    : [];

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Up next queue"
      className="wax-backdrop-in fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-end sm:justify-end sm:p-5 sm:pb-24"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="wax-sheet-up flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[var(--bg)] shadow-2xl sm:max-h-[75vh] sm:rounded-3xl">
        {/* Mobile drag handle indicator */}
        <div className="flex justify-center bg-[var(--surface)] pt-2.5 sm:hidden" aria-hidden="true">
          <span className="h-1 w-10 rounded-full bg-[var(--hairline-strong)]/40" />
        </div>

        <div className="bg-[var(--surface)] px-5 pb-3.5 pt-2.5 sm:pt-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-2xl font-semibold text-[var(--text)]">
                Up Next Queue
              </h2>
              <p className="truncate text-xs text-[var(--text-muted)]">
                {queueLabel} · {queueTracks.length} track{queueTracks.length === 1 ? '' : 's'}
                {shuffle ? ' · Artists mixed' : ''}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-pressed={shuffle}
                aria-label={shuffle ? 'Disable shuffle' : 'Mix artists with shuffle'}
                title={shuffle ? 'Shuffle On (artists mixed)' : 'Shuffle / Mix artists'}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  shuffle
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-alt)]'
                }`}
              >
                <ShuffleIcon className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close queue"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--bg)] text-[var(--text)]"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Search inside queue + discover any artist online */}
          <div className="mt-3 flex items-center gap-2 rounded-full bg-[var(--bg)] px-3.5 py-1">
            <SearchIcon className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
            <label htmlFor="queue-search" className="sr-only">
              Search queue or artists
            </label>
            <input
              id="queue-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search queue or any artist..."
              className="min-h-[36px] min-w-0 flex-1 bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear queue search"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 pb-6">
          {!qNorm && currentTrack && (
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

          {filteredQueue.length > 0 && (
            <div className={extraOnline.length > 0 ? 'mb-5' : ''}>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {qNorm ? `In queue (${filteredQueue.length})` : `Next in list (${filteredQueue.length})`}
              </p>
              <ul className="space-y-1.5">
                {filteredQueue.map((item) => (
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

          {qNorm && extraOnline.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                Play from catalog ({extraOnline.length})
              </p>
              <ul className="space-y-1.5">
                {extraOnline.map((item) => (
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

          {qNorm && filteredQueue.length === 0 && extraOnline.length === 0 && (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">
              {searchingOnline ? 'Searching catalog...' : 'No matching tracks found.'}
            </p>
          )}

          {!qNorm && upcomingTracks.length === 0 && (
            <p className="py-8 text-center text-sm text-[var(--text-muted)]">
              No upcoming tracks in this queue.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
