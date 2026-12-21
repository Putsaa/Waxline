import { motion, useReducedMotion } from 'motion/react';
import type { MoodCategory, VinylRecord } from '../data/records';
import { MOOD_FILTERS } from '../data/records';
import { HeartIcon } from './Icons';

interface RecordCrateProps {
  records: VinylRecord[];
  activeRecordId: string;
  isPlaying: boolean;
  searchQuery: string;
  selectedMood: 'All' | MoodCategory;
  savedOnly: boolean;
  savedIds: string[];
  crateState: 'ready' | 'loading' | 'error';
  onSearchChange: (val: string) => void;
  onMoodChange: (mood: 'All' | MoodCategory) => void;
  onToggleSavedOnly: () => void;
  onSelectRecord: (recordId: string) => void;
  onToggleSaveRecord: (recordId: string) => void;
  onResetFilters: () => void;
  onReloadCrate: () => void;
}

export function RecordCrate({
  records,
  activeRecordId,
  isPlaying,
  searchQuery,
  selectedMood,
  savedOnly,
  savedIds,
  crateState,
  onSearchChange,
  onMoodChange,
  onToggleSavedOnly,
  onSelectRecord,
  onToggleSaveRecord,
  onResetFilters,
  onReloadCrate,
}: RecordCrateProps) {
  const prefersReduced = useReducedMotion();

  const filtered = records.filter((rec) => {
    const matchesMood = selectedMood === 'All' || rec.mood === selectedMood;
    const matchesSaved = !savedOnly || savedIds.includes(rec.id);
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      rec.title.toLowerCase().includes(q) ||
      rec.artist.toLowerCase().includes(q) ||
      rec.catalogNo.toLowerCase().includes(q) ||
      rec.mood.toLowerCase().includes(q);
    return matchesMood && matchesSaved && matchesQuery;
  });

  return (
    <section
      id="record-crate"
      aria-labelledby="crate-heading"
      className="mx-auto max-w-6xl px-5 py-14 sm:px-8 sm:py-20"
    >
      <div className="flex flex-col justify-between gap-6 border-b border-[var(--border)] pb-6 md:flex-row md:items-end">
        <div>
          <p className="text-xs font-semibold tracking-widest uppercase text-[var(--accent)]">
            Crate Index
          </p>
          <h2 id="crate-heading" className="mt-1 text-3xl font-semibold text-[var(--text)] sm:text-4xl">
            Select a pressing to spin
          </h2>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label
              htmlFor="crate-search"
              className="mb-1 block text-xs font-medium text-[var(--text-muted)]"
            >
              Filter by title, artist, or catalog
            </label>
            <input
              id="crate-search"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search pressings..."
              className="min-h-[44px] w-full rounded-xs border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] sm:w-64"
            />
          </div>

          <button
            type="button"
            onClick={onReloadCrate}
            className="min-h-[44px] rounded-xs border border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2 text-xs font-semibold text-[var(--text)] transition hover:border-[var(--accent)] active:scale-[0.98]"
          >
            Refresh crate
          </button>
        </div>
      </div>

      {/* Mood Filter Bar */}
      <div className="mt-5 flex flex-wrap items-center gap-2">
        {MOOD_FILTERS.map((mood) => {
          const active = selectedMood === mood;
          return (
            <button
              key={mood}
              type="button"
              onClick={() => onMoodChange(mood)}
              aria-pressed={active}
              className={`min-h-[44px] rounded-xs border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
              }`}
            >
              {mood}
            </button>
          );
        })}

        <button
          type="button"
          onClick={onToggleSavedOnly}
          aria-pressed={savedOnly}
          className={`inline-flex min-h-[44px] items-center gap-2 rounded-xs border px-3.5 py-2 text-xs font-semibold transition ${
            savedOnly
              ? 'border-[var(--accent)] bg-[var(--surface-alt)] text-[var(--accent)]'
              : 'border-[var(--border-strong)] bg-[var(--surface)] text-[var(--text)] hover:border-[var(--accent)]'
          }`}
        >
          <HeartIcon filled={savedOnly} className="h-4 w-4" />
          <span>Saved ({savedIds.length})</span>
        </button>
      </div>

      {/* Loading State (R-27) */}
      {crateState === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          className="mt-8 rounded-sm border border-[var(--border)] bg-[var(--surface)] p-8 text-center"
        >
          <p className="text-base font-semibold text-[var(--text)]">Reading crate pressings...</p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Indexing sleeve artwork and track metadata.
          </p>
        </div>
      )}

      {/* Error State (R-27) */}
      {crateState === 'error' && (
        <div
          role="alert"
          className="mt-8 rounded-sm border border-[var(--accent)] bg-[var(--surface)] p-8 text-center"
        >
          <p className="text-base font-semibold text-[var(--text)]">
            Could not load the vinyl crate index.
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            Check local assets and try reloading the crate.
          </p>
          <button
            type="button"
            onClick={onReloadCrate}
            className="mt-4 min-h-[44px] rounded-xs bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-ink)] transition hover:opacity-90"
          >
            Retry loading crate
          </button>
        </div>
      )}

      {/* Empty State (R-27) */}
      {crateState === 'ready' && filtered.length === 0 && (
        <div className="mt-8 rounded-sm border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-lg font-semibold text-[var(--text)]">
            No pressings match {searchQuery.trim() ? `"${searchQuery.trim()}"` : 'the active filters'}.
          </p>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            {savedOnly && savedIds.length === 0
              ? 'Save a record from the turntable or crate first, or switch off the Saved filter.'
              : 'Reset the search query or mood filter to see all four records.'}
          </p>
          <button
            type="button"
            onClick={onResetFilters}
            className="mt-4 min-h-[44px] rounded-xs bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-[var(--accent-ink)] transition hover:opacity-90"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Record Grid */}
      {crateState === 'ready' && filtered.length > 0 && (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {filtered.map((rec) => {
            const isCurrent = rec.id === activeRecordId;
            const saved = savedIds.includes(rec.id);

            return (
              <motion.article
                key={rec.id}
                whileHover={prefersReduced ? undefined : { y: -4 }}
                transition={{ duration: 0.2 }}
                className={`group relative flex flex-col border bg-[var(--surface)] transition ${
                  isCurrent ? 'border-[var(--accent)]' : 'border-[var(--border)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectRecord(rec.id)}
                  aria-current={isCurrent ? 'true' : undefined}
                  className="block w-full text-left"
                >
                  <div className="relative overflow-hidden bg-[var(--surface-alt)]">
                    <img
                      src={rec.coverSrc}
                      alt={rec.coverAlt}
                      width={400}
                      height={400}
                      loading="lazy"
                      className="block aspect-square w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                    />
                    {isCurrent && (
                      <motion.div
                        layoutId="active-crate-marker"
                        className="absolute right-0 bottom-0 left-0 bg-[var(--accent)] px-3 py-1 text-xs font-semibold text-[var(--accent-ink)]"
                      >
                        {isPlaying ? 'Now spinning' : 'On platter'}
                      </motion.div>
                    )}
                  </div>

                  <div className="p-4 pb-2">
                    <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)] tabular-nums">
                      <span>{rec.catalogNo}</span>
                      <span>{rec.year}</span>
                    </div>
                    <h3 className="mt-1 text-xl font-semibold text-[var(--text)]">{rec.title}</h3>
                    <p className="text-sm text-[var(--text-muted)]">{rec.artist}</p>
                  </div>
                </button>

                <div className="mt-auto flex items-center justify-between gap-2 px-4 pt-2 pb-3">
                  <span className="text-xs font-medium text-[var(--text-muted)]">{rec.mood}</span>
                  <button
                    type="button"
                    onClick={() => onToggleSaveRecord(rec.id)}
                    aria-pressed={saved}
                    aria-label={saved ? `Remove ${rec.title} from saved` : `Save ${rec.title}`}
                    className={`inline-flex h-11 w-11 items-center justify-center rounded-xs border transition ${
                      saved
                        ? 'border-[var(--accent)] text-[var(--accent)]'
                        : 'border-[var(--border)] text-[var(--text-muted)] hover:border-[var(--accent)] hover:text-[var(--text)]'
                    }`}
                  >
                    <HeartIcon filled={saved} className="h-4 w-4" />
                  </button>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </section>
  );
}
