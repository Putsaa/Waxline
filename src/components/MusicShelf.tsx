import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import type { MusicTrack } from '../services/musicApi';
import { QUICK_DISCOVERY } from '../services/musicApi';
import { HeartIcon, UploadDiscIcon } from './Icons';

interface MusicShelfProps {
  tracks: MusicTrack[];
  matchedArtistName: string | null;
  activeTrackId: string | null;
  isPlaying: boolean;
  savedIds: string[];
  savedOnly: boolean;
  shelfState: 'loading' | 'ready' | 'error';
  shelfError: string | null;
  activeQueryLabel: string;
  onSelectTrack: (track: MusicTrack) => void;
  onToggleSave: (trackId: string) => void;
  onToggleSavedOnly: () => void;
  onQuickSearch: (term: string) => void;
  onRetryShelf: () => void;
  onResetFilters: () => void;
  onUploadLocalFiles: (files: FileList) => void;
}

function formatMinSec(sec: number): string {
  if (!sec || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function MusicShelf({
  tracks,
  matchedArtistName,
  activeTrackId,
  isPlaying,
  savedIds,
  savedOnly,
  shelfState,
  shelfError,
  activeQueryLabel,
  onSelectTrack,
  onToggleSave,
  onToggleSavedOnly,
  onQuickSearch,
  onRetryShelf,
  onResetFilters,
  onUploadLocalFiles,
}: MusicShelfProps) {
  const prefersReduced = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const visible = savedOnly
    ? tracks.filter((t) => savedIds.includes(t.id))
    : tracks;

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onUploadLocalFiles(e.target.files);
    }
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onUploadLocalFiles(e.dataTransfer.files);
    }
  };

  return (
    <section
      id="record-shelf"
      aria-labelledby="shelf-heading"
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`mx-auto max-w-6xl scroll-mt-[88px] overflow-x-clip px-5 py-10 sm:px-8 sm:py-14 transition ${
        dragging ? 'rounded-3xl bg-[var(--surface)]/80 ring-2 ring-[var(--accent)]' : ''
      }`}
    >
      {/* Editorial Record Crate Header */}
      <div className="mb-8 flex flex-col justify-between gap-6 rounded-3xl bg-[var(--surface)] p-5 sm:p-7 md:flex-row md:items-center">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <img
            src="/assets/vinyl-crate.jpg"
            alt="Wooden record crate filled with vinyl sleeves and studio headphones"
            width={220}
            height={165}
            className="h-28 w-36 shrink-0 rounded-2xl object-cover shadow-sm"
          />
          <div>
            <p className="text-xs font-semibold tracking-wider uppercase text-[var(--accent)]">
              {matchedArtistName ? 'Official Discography' : 'Record Crate'}
            </p>
            <h2 id="shelf-heading" className="mt-1 text-3xl font-semibold text-[var(--text)] sm:text-4xl">
              {activeQueryLabel}
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              {matchedArtistName
                ? `Official releases and top tracks by ${matchedArtistName} with synced lyrics.`
                : 'Stream official tracks online with real-time synced lyrics.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.lrc"
            multiple
            onChange={handleFileChange}
            className="sr-only"
            aria-label="Import your own audio or LRC file"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[var(--bg)] px-3.5 py-2 text-xs font-semibold text-[var(--text-muted)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--text)]"
          >
            <UploadDiscIcon className="h-3.5 w-3.5" />
            <span>Import audio</span>
          </button>
        </div>
      </div>

      {/* Genre & Artist Discovery Pills */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {QUICK_DISCOVERY.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => onQuickSearch(term)}
              className="min-h-[40px] rounded-full bg-[var(--surface)] px-3.5 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)] hover:text-[var(--accent)]"
            >
              {term}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleSavedOnly}
          aria-pressed={savedOnly}
          className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition ${
            savedOnly
              ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-alt)]'
          }`}
        >
          <HeartIcon filled={savedOnly} className="h-4 w-4" />
          <span>Saved ({savedIds.length})</span>
        </button>
      </div>

      {/* Loading State */}
      {shelfState === 'loading' && (
        <div role="status" className="rounded-2xl bg-[var(--surface)]/70 p-8">
          <p className="text-base font-semibold text-[var(--text)]">
            Pulling records from the crate...
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Fetching official songs and high-res covers.
          </p>
        </div>
      )}

      {/* Error State */}
      {shelfState === 'error' && (
        <div role="alert" className="rounded-2xl bg-[var(--surface)] p-8">
          <p className="text-base font-semibold text-[var(--text)]">
            Could not load tracks right now.
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {shelfError || 'Check your connection and retry.'}
          </p>
          <button
            type="button"
            onClick={onRetryShelf}
            className="mt-4 min-h-[44px] rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-ink)]"
          >
            Retry search
          </button>
        </div>
      )}

      {/* Empty State */}
      {shelfState === 'ready' && visible.length === 0 && (
        <div className="rounded-2xl bg-[var(--surface)]/70 p-8">
          <p className="text-base font-semibold text-[var(--text)]">
            {savedOnly
              ? 'No saved tracks in this view yet.'
              : 'No songs matched that search.'}
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {savedOnly
              ? 'Save a track with the heart button, or switch off Saved to browse all results.'
              : 'Try searching by official artist name or song title.'}
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 min-h-[44px] rounded-xl bg-[var(--accent)] px-5 py-2 text-xs font-semibold text-[var(--accent-ink)]"
          >
            Show featured crate
          </button>
        </div>
      )}

      {/* Unboxed, Borderless Tonal Track Cards */}
      {shelfState === 'ready' && visible.length > 0 && (
        <ul className="grid min-w-0 gap-3 md:grid-cols-2">
          {visible.map((item, idx) => {
            const active = item.id === activeTrackId;
            const saved = savedIds.includes(item.id);
            return (
              <motion.li
                key={item.id}
                initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.02, 0.18) }}
                className={`group flex min-w-0 items-center justify-between gap-2.5 rounded-2xl p-3 transition ${
                  active
                    ? 'bg-[var(--surface)] ring-2 ring-[var(--accent)]/60'
                    : 'bg-[var(--surface)]/55 hover:bg-[var(--surface)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectTrack(item)}
                  aria-current={active ? 'true' : undefined}
                  className="flex min-w-0 flex-1 items-center gap-3.5 text-left"
                >
                  <span className="relative h-14 w-14 shrink-0 sm:h-16 sm:w-16">
                    <span
                      aria-hidden="true"
                      className="absolute top-1 -right-1.5 h-12 w-12 rounded-full bg-[#1a1613] transition-transform duration-300 group-hover:translate-x-1.5 sm:h-14 sm:w-14"
                    />
                    <img
                      key={item.thumbnailUrl || item.artworkUrl}
                      src={item.thumbnailUrl || item.artworkUrl}
                      alt={`Cover art for ${item.title}`}
                      width={64}
                      height={64}
                      loading="eager"
                      onError={(e) => {
                        if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                          e.currentTarget.src = '/assets/midnight-kissa.jpg';
                        }
                      }}
                      className="relative z-10 h-14 w-14 rounded-xl bg-[var(--surface-alt)] object-cover shadow-xs sm:h-16 sm:w-16"
                    />
                  </span>

                  <span className="min-w-0 flex-1 pl-1">
                    <span className="flex items-center gap-2">
                      <span
                        className={`truncate text-base font-semibold ${
                          active ? 'text-[var(--accent)]' : 'text-[var(--text)]'
                        }`}
                      >
                        {item.title}
                      </span>
                      {active && (
                        <span className="shrink-0 rounded-full bg-[var(--accent)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--accent-ink)]">
                          {isPlaying ? 'Playing' : 'Cued'}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-[var(--text-muted)]">
                      {item.artist} · {item.album}
                    </span>
                  </span>
                </button>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="shrink-0 text-xs font-medium text-[var(--text-muted)] tabular-nums">
                    {item.isFullTrack ? formatMinSec(item.fullDurationSec) : '30s'}
                  </span>

                  <button
                    type="button"
                    onClick={() => onToggleSave(item.id)}
                    aria-pressed={saved}
                    aria-label={saved ? `Unsave ${item.title}` : `Save ${item.title}`}
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xl transition ${
                      saved
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg)]/60 hover:text-[var(--text)]'
                    }`}
                  >
                    <HeartIcon filled={saved} className="h-4 w-4" />
                  </button>
                </div>
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
