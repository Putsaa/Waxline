import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { LyricsResult, MusicTrack } from '../services/musicApi';
import { PipPopupIcon } from './Icons';

interface LyricsSheetProps {
  track: MusicTrack | null;
  lyrics: LyricsResult | null;
  lyricsState: 'idle' | 'loading' | 'ready' | 'error';
  lyricsError: string | null;
  currentTimeSec: number;
  syncOffsetSec: number;
  ytModeActive?: boolean;
  pipSupported: boolean;
  pipOpen: boolean;
  onChangeOffset: (nextOffset: number) => void;
  onSeek: (sec: number) => void;
  onRetryLyrics: () => void;
  onUploadLrc: (file: File) => void;
  onTogglePip: () => void;
}

function formatStamp(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function LyricsSheet({
  track,
  lyrics,
  lyricsState,
  lyricsError,
  currentTimeSec,
  syncOffsetSec,
  ytModeActive = false,
  pipSupported,
  pipOpen,
  onChangeOffset,
  onSeek,
  onRetryLyrics,
  onUploadLrc,
  onTogglePip,
}: LyricsSheetProps) {
  const prefersReduced = useReducedMotion();
  const listRef = useRef<HTMLDivElement | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const lrcInputRef = useRef<HTMLInputElement | null>(null);
  const manualScrollUntilRef = useRef(0);
  const [showSyncControls, setShowSyncControls] = useState(false);

  const effectiveTime = currentTimeSec + syncOffsetSec;

  const activeIndex = useMemo(() => {
    if (!lyrics || lyrics.mode !== 'synced' || lyrics.lines.length === 0) return -1;
    let found = -1;
    for (let i = 0; i < lyrics.lines.length; i++) {
      if (lyrics.lines[i].timeSec <= effectiveTime + 0.15) {
        found = i;
      } else {
        break;
      }
    }
    return found;
  }, [effectiveTime, lyrics]);

  useEffect(() => {
    const container = listRef.current;
    const activeEl = activeLineRef.current;
    if (activeIndex < 0 || !activeEl || !container) return;

    // Never hijack scrolling while the user is browsing the lyrics list manually
    if (Date.now() < manualScrollUntilRef.current) return;

    // Never scroll at all when the lyrics panel is outside the viewport
    const containerRect = container.getBoundingClientRect();
    if (containerRect.bottom <= 0 || containerRect.top >= window.innerHeight) return;

    // Scroll strictly inside the lyrics container so window scroll never moves
    const elRect = activeEl.getBoundingClientRect();
    const targetTop =
      container.scrollTop +
      (elRect.top - containerRect.top) -
      (containerRect.height / 2 - elRect.height / 2);

    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: prefersReduced ? 'auto' : 'smooth',
    });
  }, [activeIndex, prefersReduced]);

  const handleLrcPick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadLrc(file);
    e.target.value = '';
  };

  return (
    <div className="flex h-full flex-col gap-5">
      {/* Sunlit Listening Room Editorial Track Card (uses kissa-backdrop.jpg asset, zero divider lines) */}
      <div className="relative overflow-hidden rounded-3xl bg-[var(--surface)] p-6 sm:p-7">
        <img
          src="/assets/kissa-backdrop.jpg"
          alt=""
          aria-hidden="true"
          width={1280}
          height={720}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[var(--surface)]/95 via-[var(--surface)]/80 to-transparent"
        />

        <div className="relative z-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold tracking-wider uppercase text-[var(--accent)]">
              {track ? `${track.genre}${track.year ? ` · ${track.year}` : ''}` : 'Listening Room'}
            </span>
            {track && !track.isFullTrack && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  ytModeActive
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-[var(--bg)]/85 text-[var(--text)]'
                }`}
              >
                {ytModeActive ? 'Full · YouTube' : '30s Preview'}
              </span>
            )}
            {track && track.source === 'local' && (
              <span className="rounded-full bg-[var(--bg)]/85 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text)]">
                Local Audio
              </span>
            )}
          </div>

          <AnimatePresence mode="wait">
            <motion.h1
              key={track?.id || 'none'}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="mt-1.5 text-3xl leading-[1.08] font-semibold tracking-tight text-[var(--text)] sm:text-5xl"
            >
              {track ? track.title : 'Choose a record below'}
            </motion.h1>
          </AnimatePresence>

          {track && (
            <p className="mt-2 text-base text-[var(--text-muted)]">
              <span className="font-semibold text-[var(--text)]">{track.artist}</span>
              <span> · {track.album}</span>
            </p>
          )}
        </div>
      </div>

      {/* Unlined Tonal Lyric Sheet */}
      <div className="flex flex-1 flex-col rounded-3xl bg-[var(--surface)]/75 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
          <div>
            <h2 className="text-2xl font-semibold text-[var(--text)]">Live Lyrics</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {lyrics?.mode === 'synced'
                ? 'Tap any lyric line to jump playback to that moment.'
                : 'Synced via LRCLIB or upload your own .lrc file.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {pipSupported && (
              <button
                type="button"
                onClick={onTogglePip}
                aria-pressed={pipOpen}
                title="Keep floating lyrics visible in corner across other Chrome tabs"
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                  pipOpen
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-alt)]'
                }`}
              >
                <PipPopupIcon className="h-4 w-4" />
                <span>{pipOpen ? 'Pop-up On' : 'Float'}</span>
              </button>
            )}

            {track && (
              <>
                <input
                  ref={lrcInputRef}
                  type="file"
                  accept=".lrc,.txt"
                  onChange={handleLrcPick}
                  className="sr-only"
                  aria-label="Upload LRC lyric file"
                />
                <button
                  type="button"
                  onClick={() => lrcInputRef.current?.click()}
                  className="min-h-[38px] rounded-xl bg-[var(--bg)] px-3 text-xs font-semibold text-[var(--text)] transition hover:bg-[var(--surface-alt)]"
                >
                  + .lrc
                </button>
              </>
            )}

            {lyrics?.mode === 'synced' && (
              syncOffsetSec !== 0 ? (
                <button
                  type="button"
                  onClick={() => onChangeOffset(0)}
                  title="Reset lyrics timing back to automatic sync (0s)"
                  className="min-h-[38px] rounded-xl bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-ink)] tabular-nums transition hover:opacity-90"
                >
                  Reset ({syncOffsetSec > 0 ? `+${syncOffsetSec}s` : `${syncOffsetSec}s`})
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSyncControls((v) => !v)}
                  aria-expanded={showSyncControls}
                  className={`min-h-[38px] rounded-xl px-3 text-xs font-semibold transition ${
                    showSyncControls
                      ? 'bg-[var(--accent)]/12 text-[var(--accent)]'
                      : 'bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-alt)]'
                  }`}
                >
                  Timing
                </button>
              )
            )}
          </div>
        </div>

        {lyrics?.mode === 'synced' && syncOffsetSec !== 0 && (
          <div
            role="status"
            className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--accent)]/12 px-3.5 py-2 text-xs text-[var(--text)]"
          >
            <span>
              Lyrics shifted{' '}
              <strong className="tabular-nums">
                {syncOffsetSec > 0 ? `+${syncOffsetSec}s ahead` : `${syncOffsetSec}s behind`}
              </strong>{' '}
              of audio ({formatStamp(currentTimeSec)}).
            </span>
            <button
              type="button"
              onClick={() => onChangeOffset(0)}
              className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline"
            >
              Reset to 0s
            </button>
          </div>
        )}

        {lyrics?.mode === 'synced' && (showSyncControls || syncOffsetSec !== 0) && (
          <div className="mb-2 rounded-2xl bg-[var(--bg)]/75 p-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeOffset(syncOffsetSec - 5)}
                aria-label="Shift lyrics 5 seconds behind"
                className="min-h-[36px] rounded-lg bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] tabular-nums transition hover:bg-[var(--surface-alt)]"
              >
                -5s
              </button>
              <button
                type="button"
                onClick={() => onChangeOffset(syncOffsetSec - 1)}
                aria-label="Shift lyrics 1 second behind"
                className="min-h-[36px] rounded-lg bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] tabular-nums transition hover:bg-[var(--surface-alt)]"
              >
                -1s
              </button>
              <span className="px-2 text-xs font-semibold text-[var(--accent)] tabular-nums">
                {syncOffsetSec > 0 ? `+${syncOffsetSec}s` : `${syncOffsetSec}s`}
              </span>
              <button
                type="button"
                onClick={() => onChangeOffset(syncOffsetSec + 1)}
                aria-label="Shift lyrics 1 second ahead"
                className="min-h-[36px] rounded-lg bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] tabular-nums transition hover:bg-[var(--surface-alt)]"
              >
                +1s
              </button>
              <button
                type="button"
                onClick={() => onChangeOffset(syncOffsetSec + 5)}
                aria-label="Shift lyrics 5 seconds ahead"
                className="min-h-[36px] rounded-lg bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--text)] tabular-nums transition hover:bg-[var(--surface-alt)]"
              >
                +5s
              </button>
              {syncOffsetSec !== 0 && (
                <button
                  type="button"
                  onClick={() => onChangeOffset(0)}
                  className="min-h-[36px] rounded-lg bg-[var(--surface)] px-2.5 text-xs font-semibold text-[var(--accent)] transition hover:bg-[var(--surface-alt)]"
                >
                  Reset
                </button>
              )}
            </div>
            <p className="mt-1.5 px-1 text-[11px] text-[var(--text-muted)]">
              Keep at <strong>0s</strong> for automatic sync. Only nudge if vocals sound early or late.
            </p>
          </div>
        )}

        {/* Lyrics Body Area */}
        <div
          ref={listRef}
          onWheel={() => {
            manualScrollUntilRef.current = Date.now() + 4000;
          }}
          onTouchStart={() => {
            manualScrollUntilRef.current = Date.now() + 4000;
          }}
          className="lyrics-fade-mask mt-1 h-[400px] overflow-y-auto pr-2 sm:h-[380px]"
          aria-live="polite"
        >
          {lyricsState === 'loading' && (
            <div role="status" className="py-12">
              <p className="text-base font-semibold text-[var(--text)]">
                Fetching synced lyrics...
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Matching track metadata against LRCLIB timestamps.
              </p>
            </div>
          )}

          {lyricsState === 'error' && (
            <div role="alert" className="py-10">
              <p className="text-base font-semibold text-[var(--text)]">
                Could not load lyrics right now.
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                {lyricsError || 'The lyric service did not respond.'}
              </p>
              <button
                type="button"
                onClick={onRetryLyrics}
                className="mt-4 min-h-[44px] rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-ink)]"
              >
                Retry lyrics
              </button>
            </div>
          )}

          {lyricsState === 'ready' && lyrics?.mode === 'synced' && (
            <div className="space-y-1.5 py-4">
              {lyrics.lines.map((line, idx) => {
                const isCurrent = idx === activeIndex;
                const isPast = idx < activeIndex;
                return (
                  <button
                    key={`${line.timeSec}-${idx}`}
                    ref={isCurrent ? activeLineRef : undefined}
                    type="button"
                    onClick={() => onSeek(Math.max(0, line.timeSec - syncOffsetSec))}
                    title={`Jump to ${formatStamp(line.timeSec)}`}
                    className={`flex min-h-[44px] w-full items-baseline gap-4 rounded-xl px-3.5 py-2 text-left transition ${
                      isCurrent
                        ? 'bg-[var(--bg)] text-[var(--text)] shadow-xs'
                        : 'hover:bg-[var(--bg)]/50'
                    }`}
                  >
                    <span
                      className={`w-11 shrink-0 text-xs tabular-nums ${
                        isCurrent ? 'font-semibold text-[var(--accent)]' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {formatStamp(line.timeSec)}
                    </span>
                    <span
                      className={`transition ${
                        isCurrent
                          ? 'font-display text-2xl font-semibold text-[var(--text)] sm:text-3xl'
                          : isPast
                            ? 'text-base text-[var(--text-muted)] opacity-65'
                            : 'text-base text-[var(--text-muted)]'
                      }`}
                    >
                      {line.text}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {lyricsState === 'ready' && lyrics?.mode === 'plain' && (
            <div className="py-4">
              <p className="mb-3 text-xs font-medium text-[var(--text-muted)]">
                Timestamped sync is unavailable for this pressing; showing full lyric text.
              </p>
              <p className="whitespace-pre-line text-base leading-relaxed text-[var(--text)]">
                {lyrics.plainText}
              </p>
            </div>
          )}

          {lyricsState === 'ready' && lyrics?.mode === 'none' && (
            <div className="py-10">
              <p className="text-base font-semibold text-[var(--text)]">
                No lyrics found for this track on LRCLIB.
              </p>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                You can attach a local <code>.lrc</code> file using <strong>+ Load .lrc</strong> above, or pick another pressing from the crate.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
