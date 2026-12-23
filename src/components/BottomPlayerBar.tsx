import type { MusicTrack } from '../services/musicApi';
import type { RepeatMode } from '../utils/userStorage';
import {
  HeartIcon,
  ListMusicIcon,
  NextTrackIcon,
  PauseIcon,
  PipPopupIcon,
  PlayIcon,
  PrevTrackIcon,
  RepeatIcon,
  ShuffleIcon,
  SpeakerIcon,
} from './Icons';

interface BottomPlayerBarProps {
  track: MusicTrack | null;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  volume: number;
  isMuted: boolean;
  isSaved: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  queueOpen: boolean;
  pipSupported: boolean;
  pipOpen: boolean;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleQueue: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleSaved: () => void;
  onTogglePip: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function BottomPlayerBar({
  track,
  isPlaying,
  currentTimeSec,
  durationSec,
  volume,
  isMuted,
  isSaved,
  shuffle,
  repeatMode,
  queueOpen,
  pipSupported,
  pipOpen,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onToggleShuffle,
  onCycleRepeat,
  onToggleQueue,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleSaved,
  onTogglePip,
}: BottomPlayerBarProps) {
  const effectiveDuration =
    durationSec > 0
      ? durationSec
      : track?.fullDurationSec && track.fullDurationSec > 0
        ? track.fullDurationSec
        : 30;

  const progressPct = Math.min(
    100,
    Math.max(0, (currentTimeSec / Math.max(1, effectiveDuration)) * 100)
  );

  return (
    <aside
      aria-label="Persistent music player controls"
      className="fixed inset-x-0 bottom-0 z-40 bg-[var(--deck-surface)] text-[var(--deck-ink)] shadow-[0_-12px_32px_rgba(0,0,0,0.24)]"
      style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
    >
      {/* Full-width top progress scrubber like YouTube Music */}
      <div className="relative h-1.5 w-full bg-white/12">
        <div
          aria-hidden="true"
          className="pointer-events-none h-full bg-[var(--accent)] transition-[width] duration-150"
          style={{ width: `${progressPct.toFixed(2)}%` }}
        />
        <label htmlFor="bottom-player-seek" className="sr-only">
          Playback timeline
        </label>
        <input
          id="bottom-player-seek"
          type="range"
          min={0}
          max={Math.max(1, Math.floor(effectiveDuration))}
          value={Math.min(currentTimeSec, effectiveDuration)}
          disabled={!track}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-valuetext={`${formatTime(currentTimeSec)} of ${formatTime(effectiveDuration)}`}
          className="absolute inset-0 h-3 w-full -translate-y-1 cursor-pointer opacity-0"
        />
      </div>

      {/* Mobile live elapsed / total timestamp row right above controls */}
      {track && (
        <div className="flex items-center justify-between px-4 pt-1 text-[10px] font-medium text-[var(--deck-muted)] tabular-nums md:hidden">
          <span>{formatTime(currentTimeSec)}</span>
          <span>{formatTime(effectiveDuration)}</span>
        </div>
      )}

      <div className="mx-auto grid max-w-6xl grid-cols-[1fr_auto] items-center gap-3 px-4 py-2 sm:px-8 md:grid-cols-[1fr_auto_1fr] md:py-2.5">
        {/* Left: Mini Cover + Track Info */}
        <a
          href="#turntable"
          className="flex min-w-0 items-center gap-3 rounded-xl py-0.5 transition hover:opacity-90"
        >
          <img
            src={track?.thumbnailUrl || '/assets/midnight-kissa.jpg'}
            alt={track ? `Cover art for ${track.title}` : 'Vinyl cover'}
            width={44}
            height={44}
            onError={(e) => {
              if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                e.currentTarget.src = '/assets/midnight-kissa.jpg';
              }
            }}
            className="h-11 w-11 shrink-0 rounded-lg bg-black/30 object-cover"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-[var(--deck-ink)]">
              {track ? track.title : 'Select a song'}
            </span>
            <span className="block truncate text-xs text-[var(--deck-muted)]">
              {track ? `${track.artist}` : 'Waxline'}
            </span>
          </span>
        </a>

        {/* Center: Shuffle / Prev / Play-Pause / Next / Repeat + Time */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-pressed={shuffle}
            aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
            title={shuffle ? 'Shuffle On' : 'Shuffle Off'}
            className={`hidden h-10 w-10 items-center justify-center rounded-full transition sm:inline-flex ${
              shuffle
                ? 'bg-white/14 text-[var(--accent)]'
                : 'text-[var(--deck-muted)] hover:bg-white/10 hover:text-[var(--deck-ink)]'
            }`}
          >
            <ShuffleIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onPrevTrack}
            disabled={!track}
            aria-label="Previous track"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--deck-ink)] transition hover:bg-white/12 disabled:opacity-40"
          >
            <PrevTrackIcon className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!track}
            aria-label={isPlaying ? 'Pause playback' : 'Play track'}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm transition hover:opacity-90 disabled:opacity-40"
          >
            {isPlaying ? (
              <PauseIcon className="h-5 w-5" />
            ) : (
              <PlayIcon className="h-5 w-5 translate-x-[1px]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNextTrack}
            disabled={!track}
            aria-label="Next track"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--deck-ink)] transition hover:bg-white/12 disabled:opacity-40"
          >
            <NextTrackIcon className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label={`Repeat mode: ${repeatMode}`}
            title={
              repeatMode === 'one'
                ? 'Repeat One'
                : repeatMode === 'all'
                  ? 'Repeat All'
                  : 'Repeat Off'
            }
            className={`relative hidden h-10 w-10 items-center justify-center rounded-full transition sm:inline-flex ${
              repeatMode !== 'off'
                ? 'bg-white/14 text-[var(--accent)]'
                : 'text-[var(--deck-muted)] hover:bg-white/10 hover:text-[var(--deck-ink)]'
            }`}
          >
            <RepeatIcon one={repeatMode === 'one'} className="h-4 w-4" />
            {repeatMode === 'one' && (
              <span
                aria-hidden="true"
                className="absolute top-0.5 right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--accent)] text-[8px] font-extrabold text-[var(--accent-ink)]"
              >
                1
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleQueue}
            aria-pressed={queueOpen}
            aria-label="Open up next queue"
            title="Up next queue"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-full transition md:hidden ${
              queueOpen
                ? 'bg-white/15 text-[var(--accent)]'
                : 'text-[var(--deck-muted)] hover:bg-white/10 hover:text-[var(--deck-ink)]'
            }`}
          >
            <ListMusicIcon className="h-4 w-4" />
          </button>

          <span className="ml-2 hidden text-xs font-medium text-[var(--deck-muted)] tabular-nums md:inline">
            {formatTime(currentTimeSec)} / {formatTime(effectiveDuration)}
          </span>
        </div>

        {/* Right: Save, Volume, and Pop-up Lyrics (desktop/tablet) */}
        <div className="hidden items-center justify-end gap-2 md:flex">
          <button
            type="button"
            onClick={onToggleQueue}
            aria-pressed={queueOpen}
            aria-label="Toggle up next queue"
            title="Up next queue"
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
              queueOpen
                ? 'bg-white/15 text-[var(--accent)]'
                : 'text-[var(--deck-muted)] hover:bg-white/10 hover:text-[var(--deck-ink)]'
            }`}
          >
            <ListMusicIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onToggleSaved}
            disabled={!track}
            aria-pressed={isSaved}
            aria-label={isSaved ? 'Remove from saved tracks' : 'Save track'}
            className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition disabled:opacity-40 ${
              isSaved
                ? 'text-[var(--accent)]'
                : 'text-[var(--deck-muted)] hover:bg-white/10 hover:text-[var(--deck-ink)]'
            }`}
          >
            <HeartIcon filled={isSaved} className="h-4 w-4" />
          </button>

          <div className="flex items-center gap-1.5 rounded-xl bg-black/25 px-2.5 py-1">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              aria-pressed={isMuted}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--deck-ink)] transition hover:bg-white/10"
            >
              <SpeakerIcon muted={isMuted || volume === 0} className="h-4 w-4" />
            </button>
            <label htmlFor="bottom-gain" className="sr-only">
              Master volume
            </label>
            <input
              id="bottom-gain"
              type="range"
              min={0}
              max={100}
              value={isMuted ? 0 : Math.round(volume * 100)}
              onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
              className="kissa-range w-20"
            />
          </div>

          {pipSupported && (
            <button
              type="button"
              onClick={onTogglePip}
              aria-pressed={pipOpen}
              aria-label={pipOpen ? 'Close floating lyrics pop-up' : 'Open floating lyrics pop-up'}
              className={`inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition ${
                pipOpen
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-white/10 text-[var(--deck-ink)] hover:bg-white/20'
              }`}
            >
              <PipPopupIcon className="h-4 w-4" />
              <span>{pipOpen ? 'Pop-up On' : 'Pop-up'}</span>
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
