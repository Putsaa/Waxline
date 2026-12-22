import { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { MusicTrack } from '../services/musicApi';
import type { YtMatchCandidate } from '../services/youtubeSearch';
import type { RepeatMode } from '../utils/userStorage';
import { musicPlayer } from '../audio/audioPlayer';
import { MiniVinylSpinner } from './VinylLoader';
import { YouTubeStagePlayer } from './YouTubeStagePlayer';
import {
  HeartIcon,
  NextTrackIcon,
  PauseIcon,
  PlayIcon,
  PrevTrackIcon,
  RepeatIcon,
  ShuffleIcon,
  SpeakerIcon,
} from './Icons';

interface TurntableStageProps {
  track: MusicTrack | null;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  rpm: 33 | 45;
  volume: number;
  isMuted: boolean;
  crackleEnabled: boolean;
  isSaved: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  audioError: string | null;
  ytModeActive: boolean;
  ytLoading: boolean;
  ytCandidates: YtMatchCandidate[];
  ytSeekRequest: { seq: number; sec: number } | null;
  ytFallbackUrl?: string | null;
  onYtTimeUpdate: (sec: number, dur: number) => void;
  onYtPlayingChange: (playing: boolean) => void;
  onYtEnded: () => void;
  onYtExhausted: () => void;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onSeek: (sec: number) => void;
  onToggleRpm: () => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleCrackle: () => void;
  onToggleSaved: () => void;
  onRetryAudio: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function TurntableStage({
  track,
  isPlaying,
  currentTimeSec,
  durationSec,
  rpm,
  volume,
  isMuted,
  crackleEnabled,
  isSaved,
  shuffle,
  repeatMode,
  audioError,
  ytModeActive,
  ytLoading,
  ytCandidates,
  ytSeekRequest,
  ytFallbackUrl = null,
  onYtTimeUpdate,
  onYtPlayingChange,
  onYtEnded,
  onYtExhausted,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onToggleShuffle,
  onCycleRepeat,
  onSeek,
  onToggleRpm,
  onVolumeChange,
  onToggleMute,
  onToggleCrackle,
  onToggleSaved,
  onRetryAudio,
}: TurntableStageProps) {
  const prefersReduced = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const discPulseRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const renderFrame = () => {
      const styles = getComputedStyle(document.documentElement);
      const accent = styles.getPropertyValue('--accent').trim() || '#e86a3a';

      const metrics = musicPlayer.getMetrics(isPlaying);
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const barCount = 28;
      const gap = 3;
      const barWidth = (w - gap * (barCount - 1)) / barCount;

      for (let i = 0; i < barCount; i++) {
        const binVal = !prefersReduced && isPlaying ? metrics.bins[i % 20] / 255 : 0;
        const barH = Math.max(3, Math.round(binVal * (h - 4)));
        const x = i * (barWidth + gap);
        const y = h - barH;
        ctx.fillStyle = binVal > 0.05 ? accent : 'rgba(248, 244, 236, 0.22)';
        ctx.fillRect(x, y, barWidth, barH);
      }

      if (discPulseRef.current) {
        if (isPlaying && !prefersReduced) {
          const scale = 1 + metrics.bassEnergy * 0.035;
          discPulseRef.current.style.transform = `scale(${scale.toFixed(4)})`;
        } else {
          discPulseRef.current.style.transform = 'scale(1)';
        }
      }

      if (isPlaying && !prefersReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, prefersReduced, track?.id]);

  const coverSrc = track?.artworkUrl || '/assets/midnight-kissa.jpg';
  const coverAlt = track
    ? `Album cover for ${track.title} by ${track.artist}`
    : 'Default vinyl sleeve artwork';
  const spinDuration = rpm === 45 ? '1.33s' : '1.8s';

  const effectiveDuration =
    durationSec > 0
      ? durationSec
      : track?.fullDurationSec && track.fullDurationSec > 0
        ? track.fullDurationSec
        : 30;

  return (
    <div
      className="relative overflow-hidden rounded-3xl bg-[var(--deck-surface)] p-5 text-[var(--deck-ink)] sm:p-6"
      style={{ boxShadow: 'var(--shadow-sleeve)' }}
    >
      {/* Walnut & brushed aluminum turntable plinth texture */}
      <img
        src="/assets/turntable-plinth.jpg"
        alt=""
        aria-hidden="true"
        width={1280}
        height={720}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#17120e]/55 via-[#17120e]/60 to-[#120d0a]/90"
      />

      <div className="relative z-10 flex flex-col">
        {/* Top Hardware Plate Indicator */}
        <div className="mb-3 flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wider uppercase text-[var(--deck-muted)]">
          <span>Direct-Drive Deck · Waxline MK-II</span>
          {!track ? (
            <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-bold text-[var(--deck-ink)]">
              Standby
            </span>
          ) : ytModeActive ? (
            <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-[10px] font-bold text-[var(--accent-ink)]">
              Full · YouTube
            </span>
          ) : ytLoading ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-bold text-[var(--deck-ink)]">
              <MiniVinylSpinner className="h-3 w-3" />
              <span>Loading Full</span>
            </span>
          ) : !track.isFullTrack ? (
            <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-bold text-[var(--deck-ink)]">
              30s Preview
            </span>
          ) : track.source === 'local' ? (
            <span className="rounded-full bg-white/12 px-2.5 py-0.5 text-[10px] font-bold text-[var(--deck-ink)]">
              Local Audio
            </span>
          ) : null}
        </div>

        {/* Sculptural Vinyl Turntable (ALWAYS visible — Sleeve + Platter + Tonearm) */}
        <div className="relative mx-auto flex w-full max-w-[440px] items-center justify-between py-2 sm:py-3">
          {/* Square Album Sleeve */}
          <AnimatePresence mode="wait">
            <motion.div
              key={track?.id || 'empty'}
              initial={prefersReduced ? false : { opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-[55%] shrink-0 overflow-hidden rounded-lg bg-[#1d1713]"
              style={{ boxShadow: '0 18px 38px rgba(0, 0, 0, 0.45)' }}
            >
              <img
                src={coverSrc}
                alt={coverAlt}
                width={480}
                height={480}
                fetchPriority="high"
                onError={(e) => {
                  if (track?.thumbnailUrl && e.currentTarget.src !== track.thumbnailUrl && !e.currentTarget.dataset.triedThumb) {
                    e.currentTarget.dataset.triedThumb = '1';
                    e.currentTarget.src = track.thumbnailUrl;
                  } else if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                    e.currentTarget.src = '/assets/midnight-kissa.jpg';
                  }
                }}
                className="block aspect-square w-full object-cover"
              />
              {/* Subtle archival sleeve spine glint */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-white/20 to-transparent"
              />
            </motion.div>
          </AnimatePresence>

          {/* Strobe Platter + Spinning 12-inch Vinyl Disc */}
          <div
            ref={discPulseRef}
            className="strobe-platter relative -ml-14 flex w-[57%] shrink-0 items-center justify-center rounded-full p-1.5 transition-transform duration-75 sm:-ml-16"
            style={{ boxShadow: 'var(--shadow-disc)' }}
          >
            <div
              className="vinyl-disc platter-spin relative aspect-square w-full rounded-full"
              style={
                {
                  '--spin-duration': spinDuration,
                  '--spin-state': isPlaying ? 'running' : 'paused',
                } as React.CSSProperties
              }
            >
              {/* Center Label with Track Artwork */}
              <div className="absolute inset-0 m-auto flex h-[38%] w-[38%] items-center justify-center overflow-hidden rounded-full ring-2 ring-[var(--accent)] bg-[#1c1612]">
                <img
                  src={track?.thumbnailUrl || coverSrc}
                  alt=""
                  width={120}
                  height={120}
                  onError={(e) => {
                    if (!e.currentTarget.src.endsWith('/assets/midnight-kissa.jpg')) {
                      e.currentTarget.src = '/assets/midnight-kissa.jpg';
                    }
                  }}
                  className="h-full w-full object-cover"
                />
                <span
                  aria-hidden="true"
                  className="absolute h-3 w-3 rounded-full bg-[#e6dccb] shadow-inner"
                />
              </div>
            </div>

            {/* Articulated S-shaped Tonearm */}
            <motion.svg
              viewBox="0 0 90 160"
              aria-hidden="true"
              className="pointer-events-none absolute -top-2 -right-2 h-[80%] w-auto drop-shadow"
              initial={false}
              animate={{ rotate: isPlaying ? 21 : 0 }}
              transition={
                prefersReduced
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 115, damping: 18 }
              }
              style={{ transformOrigin: '66px 22px' }}
            >
              <circle cx="66" cy="22" r="12" fill="#2c241e" />
              <circle cx="66" cy="22" r="5" fill="#e86a3a" />
              <path
                d="M66 22 L62 84 C60 105 46 116 32 128"
                fill="none"
                stroke="#d6cab8"
                strokeWidth="4"
                strokeLinecap="round"
              />
              <rect
                x="22"
                y="124"
                width="13"
                height="21"
                rx="2"
                transform="rotate(32 28.5 134.5)"
                fill="#f4efe6"
              />
              <circle cx="23" cy="144" r="2.5" fill="#e86a3a" />
            </motion.svg>
          </div>
        </div>

        {/* Live Spectrum + Status Row (No divider line) */}
        <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-black/25 px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-[var(--deck-ink)]">
              {ytModeActive
                ? isPlaying
                  ? `Full stream · ${formatTime(effectiveDuration)}`
                  : `Paused · ${formatTime(effectiveDuration)}`
                : ytLoading
                  ? 'Finding full official stream...'
                  : isPlaying
                    ? `Spinning at ${rpm === 45 ? '45' : '33 1/3'} RPM`
                    : track
                      ? track.isFullTrack
                        ? `Needle parked · Full track (${formatTime(effectiveDuration)})`
                        : 'Needle parked · 30s fallback preview'
                      : 'Select a record from the crate'}
            </p>
            {!ytModeActive && ytFallbackUrl && (
              <a
                href={ytFallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                Open full track on YouTube
              </a>
            )}
          </div>
          <canvas
            ref={canvasRef}
            width={168}
            height={28}
            aria-hidden="true"
            className="h-[28px] w-[140px] shrink-0 sm:w-[168px]"
          />
        </div>

        {audioError && (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#3d1f16] px-4 py-3 text-xs text-[var(--deck-ink)]"
          >
            <span>{audioError}</span>
            <button
              type="button"
              onClick={onRetryAudio}
              className="min-h-[40px] rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-ink)] transition hover:opacity-90"
            >
              Retry audio
            </button>
          </div>
        )}

        {/* Scrubbable Progress Bar */}
        <div className="mt-4">
          <label htmlFor="preview-progress" className="sr-only">
            Track playback position
          </label>
          <input
            id="preview-progress"
            type="range"
            min={0}
            max={Math.max(1, Math.floor(effectiveDuration))}
            value={Math.min(currentTimeSec, effectiveDuration)}
            disabled={!track}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-valuetext={`${formatTime(currentTimeSec)} of ${formatTime(effectiveDuration)}`}
            className="kissa-range w-full"
          />
          <div className="mt-0.5 flex justify-between text-xs font-medium text-[var(--deck-muted)] tabular-nums">
            <span>{formatTime(currentTimeSec)}</span>
            <span>{formatTime(effectiveDuration)}</span>
          </div>
        </div>

        {/* Primary Transport Row (balanced 2-row grid for mobile) */}
        <div className="mt-4 flex flex-col gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onPrevTrack}
                disabled={!track}
                aria-label="Previous track"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-[var(--deck-ink)] transition hover:bg-white/20 disabled:opacity-45"
              >
                <PrevTrackIcon className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                disabled={!track}
                aria-label={isPlaying ? 'Pause playback' : 'Play record'}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-ink)] transition hover:opacity-90 disabled:opacity-45"
              >
                {isPlaying ? (
                  <>
                    <PauseIcon className="h-4 w-4" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <PlayIcon className="h-4 w-4" />
                    <span>{track?.isFullTrack ? 'Play Track' : 'Play Preview'}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onNextTrack}
                disabled={!track}
                aria-label="Next track"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-[var(--deck-ink)] transition hover:bg-white/20 disabled:opacity-45"
              >
                <NextTrackIcon className="h-5 w-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={onToggleSaved}
              disabled={!track}
              aria-pressed={isSaved}
              aria-label={isSaved ? 'Remove from saved tracks' : 'Save track'}
              className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition disabled:opacity-45 ${
                isSaved
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-white/10 text-[var(--deck-ink)] hover:bg-white/20'
              }`}
            >
              <HeartIcon filled={isSaved} className="h-5 w-5" />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleShuffle}
                aria-pressed={shuffle}
                aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                title={shuffle ? 'Shuffle On' : 'Shuffle Off'}
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  shuffle
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-white/10 text-[var(--deck-ink)] hover:bg-white/20'
                }`}
              >
                <ShuffleIcon className="h-4 w-4" />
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
                className={`inline-flex h-10 w-10 items-center justify-center rounded-xl transition ${
                  repeatMode !== 'off'
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-white/10 text-[var(--deck-ink)] hover:bg-white/20'
                }`}
              >
                <RepeatIcon one={repeatMode === 'one'} className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleRpm}
                aria-pressed={rpm === 45}
                title={rpm === 45 ? 'Fast playback (1.12x)' : 'Normal playback speed (1.0x)'}
                className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold tabular-nums transition ${
                  rpm === 45
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-white/10 text-[var(--deck-ink)] hover:bg-white/20'
                }`}
              >
                {rpm === 45 ? '45 RPM' : '33 1/3'}
              </button>

              <button
                type="button"
                onClick={onToggleCrackle}
                aria-pressed={crackleEnabled}
                title="Subtle vinyl surface crackle"
                className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold transition ${
                  crackleEnabled
                    ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'bg-white/10 text-[var(--deck-ink)] hover:bg-white/20'
                }`}
              >
                Crackle {crackleEnabled ? 'On' : 'Off'}
              </button>
            </div>
          </div>
        </div>

        {/* Volume Row (Tonal capsule, no hairline divider) */}
        <div className="mt-4 flex items-center gap-3 rounded-xl bg-black/25 px-3 py-1.5">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
            aria-pressed={isMuted}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-[var(--deck-ink)] transition hover:bg-white/10"
          >
            <SpeakerIcon muted={isMuted || volume === 0} className="h-5 w-5" />
          </button>
          <label htmlFor="master-gain" className="text-xs font-medium text-[var(--deck-muted)]">
            Gain
          </label>
          <input
            id="master-gain"
            type="range"
            min={0}
            max={100}
            value={isMuted ? 0 : Math.round(volume * 100)}
            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
            aria-valuetext={`${isMuted ? 0 : Math.round(volume * 100)} percent`}
            className="kissa-range flex-1"
          />
          <span className="w-10 text-right text-xs font-medium text-[var(--deck-muted)] tabular-nums">
            {isMuted ? 0 : Math.round(volume * 100)}%
          </span>
        </div>

        {/* Compact visible YouTube source monitor tucked below controls when playing full fallback */}
        {ytModeActive && (
          <YouTubeStagePlayer
            candidates={ytCandidates}
            isPlaying={isPlaying}
            volume={volume}
            isMuted={isMuted}
            seekRequest={ytSeekRequest}
            onTimeUpdate={onYtTimeUpdate}
            onPlayingChange={onYtPlayingChange}
            onEnded={onYtEnded}
            onExhausted={onYtExhausted}
          />
        )}
      </div>
    </div>
  );
}
