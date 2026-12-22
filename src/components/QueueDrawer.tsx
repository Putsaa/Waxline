import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { searchCatalog, type MusicTrack } from '../services/musicApi';
import { CloseIcon, SearchIcon, ShuffleIcon } from './Icons';
import { QueueLoadingSkeleton } from './VinylLoader';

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

const DEFAULT_RATIO = 0.64;
const EXPANDED_RATIO = 0.92;
const CLOSE_DRAG_PX = 95;
const SNAP_THRESHOLD_PX = 45;
const TAP_TOLERANCE_PX = 8;

function getViewportHeight(): number {
  if (typeof window === 'undefined') return 800;
  return window.visualViewport?.height || window.innerHeight || 800;
}

function checkIsMobileSheet(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(max-width: 639px)').matches;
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
  const [matchedArtist, setMatchedArtist] = useState<string | null>(null);
  const [searchingOnline, setSearchingOnline] = useState(false);

  const [isMobile, setIsMobile] = useState(checkIsMobileSheet);
  const [viewportH, setViewportH] = useState(getViewportHeight);
  const [sheetSnap, setSheetSnap] = useState<'default' | 'expanded'>('default');
  const [dragDeltaY, setDragDeltaY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);

  const dragStartYRef = useRef<number | null>(null);
  const dragPointerIdRef = useRef<number | null>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setOnlineMatches([]);
      setMatchedArtist(null);
      setSheetSnap('default');
      setDragDeltaY(0);
      setIsDragging(false);
      setHasInteracted(false);
      dragStartYRef.current = null;
      dragPointerIdRef.current = null;
      return;
    }

    const syncViewport = () => {
      setIsMobile(checkIsMobileSheet());
      setViewportH(getViewportHeight());
    };
    syncViewport();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, [onClose, open]);

  useEffect(() => {
    if (!open) return;
    const clean = query.trim();
    if (clean.length < 2) {
      setOnlineMatches([]);
      setMatchedArtist(null);
      setSearchingOnline(false);
      return;
    }
    const controller = new AbortController();
    setOnlineMatches([]);
    setMatchedArtist(null);
    setSearchingOnline(true);
    const timer = window.setTimeout(() => {
      searchCatalog(clean, controller.signal)
        .then((res) => {
          if (!controller.signal.aborted) {
            setOnlineMatches(res.tracks);
            setMatchedArtist(res.matchedArtistName);
            setSearchingOnline(false);
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setOnlineMatches([]);
            setMatchedArtist(null);
            setSearchingOnline(false);
          }
        });
    }, 320);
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

  const defaultPx = Math.round(viewportH * DEFAULT_RATIO);
  const expandedPx = Math.round(viewportH * EXPANDED_RATIO);
  const basePx = sheetSnap === 'expanded' ? expandedPx : defaultPx;

  let renderedHeightPx = basePx;
  let renderedTranslateY = 0;

  if (isDragging) {
    const candidateHeight = basePx - dragDeltaY;
    if (candidateHeight > expandedPx) {
      renderedHeightPx = expandedPx + Math.min(20, Math.round((candidateHeight - expandedPx) * 0.15));
    } else if (candidateHeight >= defaultPx) {
      renderedHeightPx = candidateHeight;
    } else {
      renderedHeightPx = defaultPx;
      renderedTranslateY = defaultPx - candidateHeight;
    }
  }

  const handleDragStart = (e: ReactPointerEvent<HTMLElement>) => {
    if (!isMobile) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button[data-no-drag="true"], input, a, select, textarea')) return;

    dragStartYRef.current = e.clientY;
    dragPointerIdRef.current = e.pointerId;
    setIsDragging(true);
    setHasInteracted(true);
    setDragDeltaY(0);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer id
    }
  };

  const handleDragMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!isDragging || dragStartYRef.current === null) return;
    if (dragPointerIdRef.current !== null && e.pointerId !== dragPointerIdRef.current) return;
    setDragDeltaY(e.clientY - dragStartYRef.current);
  };

  const finishDrag = (e: ReactPointerEvent<HTMLElement>, canceled = false) => {
    if (!isDragging || dragStartYRef.current === null) return;
    if (dragPointerIdRef.current !== null && e.pointerId !== dragPointerIdRef.current) return;

    const delta = canceled ? 0 : e.clientY - dragStartYRef.current;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore if pointer already released
    }

    dragStartYRef.current = null;
    dragPointerIdRef.current = null;
    setIsDragging(false);
    setDragDeltaY(0);

    if (canceled) return;

    if (Math.abs(delta) < TAP_TOLERANCE_PX) {
      if (e.currentTarget.getAttribute('data-handle-tap') === 'true') {
        setSheetSnap((prev) => (prev === 'expanded' ? 'default' : 'expanded'));
      }
      return;
    }

    const candidateHeight = basePx - delta;
    if (candidateHeight < defaultPx - CLOSE_DRAG_PX) {
      onClose();
      return;
    }

    if (sheetSnap === 'default') {
      if (delta < -SNAP_THRESHOLD_PX) {
        setSheetSnap('expanded');
      }
    } else if (delta > SNAP_THRESHOLD_PX) {
      setSheetSnap('default');
    }
  };

  const mobileSheetStyle = isMobile
    ? {
        height: `${renderedHeightPx}px`,
        transform: `translate3d(0, ${renderedTranslateY}px, 0)`,
        transition: isDragging
          ? 'none'
          : 'height 260ms cubic-bezier(0.22, 1, 0.36, 1), transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
        animation: hasInteracted ? 'none' : undefined,
      }
    : undefined;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Up next queue"
      className="wax-backdrop-in fixed inset-0 z-50 flex touch-none items-end justify-center overscroll-contain bg-black/50 sm:items-end sm:justify-end sm:p-5 sm:pb-24"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        data-sheet-state={sheetSnap}
        style={mobileSheetStyle}
        className="wax-sheet-up flex max-h-[94dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-[var(--bg)] shadow-2xl sm:h-auto sm:max-h-[75vh] sm:rounded-3xl"
      >
        {/* Interactive mobile drag handle bar */}
        <button
          type="button"
          data-handle-tap="true"
          data-queue-handle="true"
          aria-label={
            sheetSnap === 'expanded'
              ? 'Collapse queue or drag down to close'
              : 'Expand queue or drag down to close'
          }
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          className="flex min-h-[28px] w-full shrink-0 cursor-grab touch-none items-center justify-center bg-[var(--surface)] py-2.5 select-none active:cursor-grabbing sm:hidden"
        >
          <span
            aria-hidden="true"
            className={`h-1.5 rounded-full transition-[width,background-color] ${
              isDragging
                ? 'w-14 bg-[var(--accent)]/80'
                : 'w-12 bg-[var(--hairline-strong)]/55'
            }`}
          />
        </button>

        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={(e) => finishDrag(e, false)}
          onPointerCancel={(e) => finishDrag(e, true)}
          className="shrink-0 touch-none bg-[var(--surface)] px-5 pb-3.5 pt-1 sm:touch-auto sm:pt-4"
        >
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
                data-no-drag="true"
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
                data-no-drag="true"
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
              className="min-h-[36px] min-w-0 flex-1 touch-auto bg-transparent text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                data-no-drag="true"
                onClick={() => setQuery('')}
                aria-label="Clear queue search"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text)]"
              >
                <CloseIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div
          data-queue-scroll="true"
          className="min-h-0 flex-1 touch-pan-y overflow-y-auto overscroll-contain p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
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
                  {currentTrack.fullDurationSec > 0 ? formatMinSec(currentTrack.fullDurationSec) : '30s'}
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
                        loading="lazy"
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
                        {item.fullDurationSec > 0 ? formatMinSec(item.fullDurationSec) : '30s'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {qNorm && searchingOnline && extraOnline.length === 0 && filteredQueue.length > 0 && (
            <QueueLoadingSkeleton label="Loading full catalog..." compact />
          )}

          {qNorm && extraOnline.length > 0 && (
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--accent)]">
                {matchedArtist
                  ? `${matchedArtist} (${extraOnline.length})`
                  : `Play from catalog (${extraOnline.length})`}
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
                        loading="lazy"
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
                        {item.fullDurationSec > 0 ? formatMinSec(item.fullDurationSec) : '30s'}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {qNorm && filteredQueue.length === 0 && extraOnline.length === 0 && (
            searchingOnline ? (
              <QueueLoadingSkeleton label="Searching catalog..." />
            ) : (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">
                No matching tracks found.
              </p>
            )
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
