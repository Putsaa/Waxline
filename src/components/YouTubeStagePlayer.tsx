import { useEffect, useRef, useState } from 'react';
import type { YtMatchCandidate } from '../services/youtubeSearch';

interface YtPlayerInstance {
  loadVideoById: (id: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (sec: number, allowSeekAhead?: boolean) => void;
  setVolume: (vol: number) => void;
  mute: () => void;
  unMute: () => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  destroy: () => void;
}

interface YtNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (e: { target: YtPlayerInstance }) => void;
        onStateChange?: (e: { data: number; target: YtPlayerInstance }) => void;
        onError?: () => void;
      };
    }
  ) => YtPlayerInstance;
  PlayerState?: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
  };
}

declare global {
  interface Window {
    YT?: YtNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YtNamespace | null> | null = null;

function loadYouTubeIframeApi(): Promise<YtNamespace | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    const timer = window.setTimeout(() => resolve(window.YT || null), 9000);
    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timer);
      if (typeof prevReady === 'function') prevReady();
      resolve(window.YT || null);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    document.head.appendChild(script);
  });

  return ytApiPromise;
}

interface YouTubeStagePlayerProps {
  candidates: YtMatchCandidate[];
  isPlaying: boolean;
  volume: number;
  isMuted: boolean;
  seekRequest: { seq: number; sec: number } | null;
  onTimeUpdate: (sec: number, dur: number) => void;
  onPlayingChange: (playing: boolean) => void;
  onEnded: () => void;
  onExhausted: () => void;
}

export function YouTubeStagePlayer({
  candidates,
  isPlaying,
  volume,
  isMuted,
  seekRequest,
  onTimeUpdate,
  onPlayingChange,
  onEnded,
  onExhausted,
}: YouTubeStagePlayerProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YtPlayerInstance | null>(null);
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [ready, setReady] = useState(false);

  const callbacksRef = useRef({
    onTimeUpdate,
    onPlayingChange,
    onEnded,
    onExhausted,
    isPlaying,
    volume,
    isMuted,
  });

  useEffect(() => {
    callbacksRef.current = {
      onTimeUpdate,
      onPlayingChange,
      onEnded,
      onExhausted,
      isPlaying,
      volume,
      isMuted,
    };
  }, [isMuted, isPlaying, onEnded, onExhausted, onPlayingChange, onTimeUpdate, volume]);

  const activeCandidate = candidates[candidateIdx] || null;
  const candidateKey = candidates.map((c) => c.videoId).join(',');

  useEffect(() => {
    setCandidateIdx(0);
  }, [candidateKey]);

  useEffect(() => {
    if (!activeCandidate || !hostRef.current) return;
    let disposed = false;

    const mount = async () => {
      const YT = await loadYouTubeIframeApi();
      if (disposed || !YT?.Player || !hostRef.current) {
        if (!disposed) callbacksRef.current.onExhausted();
        return;
      }

      if (playerRef.current) {
        try {
          playerRef.current.loadVideoById(activeCandidate.videoId);
          if (callbacksRef.current.isPlaying) {
            playerRef.current.playVideo();
          } else {
            playerRef.current.pauseVideo();
          }
          return;
        } catch {
          // Fall through and recreate player
        }
      }

      const mountNode = document.createElement('div');
      hostRef.current.innerHTML = '';
      hostRef.current.appendChild(mountNode);

      const player = new YT.Player(mountNode, {
        videoId: activeCandidate.videoId,
        playerVars: {
          autoplay: callbacksRef.current.isPlaying ? 1 : 0,
          controls: 1,
          modestbranding: 1,
          rel: 0,
          playsinline: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e) => {
            if (disposed) return;
            playerRef.current = e.target;
            setReady(true);
            e.target.setVolume(Math.round(callbacksRef.current.volume * 100));
            if (callbacksRef.current.isMuted) e.target.mute();
            else e.target.unMute();
            if (callbacksRef.current.isPlaying) {
              e.target.playVideo();
            }
          },
          onStateChange: (e) => {
            if (disposed) return;
            // 0 = ENDED, 1 = PLAYING, 2 = PAUSED
            if (e.data === 1) {
              callbacksRef.current.onPlayingChange(true);
            } else if (e.data === 2) {
              callbacksRef.current.onPlayingChange(false);
            } else if (e.data === 0) {
              callbacksRef.current.onPlayingChange(false);
              callbacksRef.current.onEnded();
            }
          },
          onError: () => {
            if (disposed) return;
            setCandidateIdx((prev) => {
              const next = prev + 1;
              if (next >= candidates.length) {
                callbacksRef.current.onExhausted();
                return prev;
              }
              return next;
            });
          },
        },
      });
      playerRef.current = player;
    };

    void mount();

    return () => {
      disposed = true;
    };
  }, [activeCandidate?.videoId, candidates.length]);

  useEffect(() => {
    return () => {
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Ignore teardown errors
        }
        playerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!ready || !playerRef.current) return;
    try {
      if (isPlaying) playerRef.current.playVideo();
      else playerRef.current.pauseVideo();
    } catch {
      // Ignore state transition errors
    }
  }, [isPlaying, ready]);

  useEffect(() => {
    if (!ready || !playerRef.current) return;
    try {
      playerRef.current.setVolume(Math.round(volume * 100));
      if (isMuted || volume === 0) playerRef.current.mute();
      else playerRef.current.unMute();
    } catch {
      // Ignore volume errors
    }
  }, [isMuted, ready, volume]);

  useEffect(() => {
    if (!ready || !playerRef.current || !seekRequest) return;
    try {
      playerRef.current.seekTo(seekRequest.sec, true);
    } catch {
      // Ignore seek errors
    }
  }, [ready, seekRequest]);

  // Poll current timestamp while playing so LRCLIB Live Lyrics stay locked in sync
  useEffect(() => {
    if (!ready || !playerRef.current) return;
    const timer = window.setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const cur = p.getCurrentTime?.() || 0;
        const dur = p.getDuration?.() || 0;
        if (Number.isFinite(cur) && Number.isFinite(dur)) {
          callbacksRef.current.onTimeUpdate(cur, dur);
        }
      } catch {
        // Ignore transient poll errors
      }
    }, 300);
    return () => window.clearInterval(timer);
  }, [ready]);

  return (
    <div className="mt-6 flex flex-col gap-3 rounded-2xl bg-[var(--surface)]/80 p-3.5 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
      <div
        ref={hostRef}
        className="aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-black sm:w-[212px] [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0"
      />
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
          Full-Length Audio Source
        </p>
        <p className="mt-1 truncate text-sm font-semibold text-[var(--text)]">
          {activeCandidate?.channel || 'YouTube'}
        </p>
        <p className="mt-0.5 line-clamp-2 text-xs text-[var(--text-muted)]">
          {activeCandidate?.title || 'Streaming full track via YouTube embed'}
        </p>
        <p className="mt-1.5 text-[11px] text-[var(--text-muted)]">
          Played in full via official YouTube embed while the direct audio catalog does not carry this release.
        </p>
      </div>
    </div>
  );
}
