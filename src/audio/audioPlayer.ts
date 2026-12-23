export interface AudioMetrics {
  bins: Uint8Array<ArrayBuffer>;
  bassEnergy: number;
  midEnergy: number;
  overallEnergy: number;
}

interface PlaybackCallbacks {
  onTimeUpdate: (sec: number, dur: number) => void;
  onEnded: () => void;
  onError: (msg: string) => void;
}

/**
 * Native HTML5 <audio> player designed for reliable background and lock-screen
 * playback on iOS Safari, iPhone Home Screen PWAs, Android Chrome, and desktop.
 *
 * Importantly, the <audio> element is NEVER routed through AudioContext
 * createMediaElementSource(), because iOS suspends AudioContext when the screen
 * locks or the app moves to the background, which otherwise silences playback.
 * Optional vinyl crackle runs on its own independent AudioContext only when enabled.
 */
class RealMusicPlayer {
  private audio: HTMLAudioElement | null = null;
  private crackleCtx: AudioContext | null = null;
  private crackleGain: GainNode | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private bins = new Uint8Array(new ArrayBuffer(32));
  private volume = 0.78;
  private muted = false;
  private crackleEnabled = false;
  private loopEnabled = false;
  private rpm: 33 | 45 = 33;
  private callbacks: PlaybackCallbacks | null = null;

  private ensureAudioElement(): HTMLAudioElement {
    if (!this.audio) {
      const el = new Audio();
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');

      const emitTime = () => {
        const dur =
          Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
        const pos = el.currentTime || 0;
        this.callbacks?.onTimeUpdate(pos, dur);
        this.syncMediaPosition(pos, dur, el.playbackRate || 1);
      };

      el.addEventListener('loadedmetadata', emitTime);
      el.addEventListener('durationchange', emitTime);
      el.addEventListener('timeupdate', emitTime);
      el.addEventListener('ended', () => {
        this.callbacks?.onEnded();
      });
      el.addEventListener('error', () => {
        this.callbacks?.onError('Audio stream could not be loaded for this track.');
      });

      this.audio = el;
    }
    return this.audio;
  }

  private syncMediaPosition(positionSec: number, durationSec: number, playbackRate: number) {
    if (
      typeof navigator === 'undefined' ||
      !('mediaSession' in navigator) ||
      typeof navigator.mediaSession.setPositionState !== 'function' ||
      durationSec <= 0
    ) {
      return;
    }
    try {
      navigator.mediaSession.setPositionState({
        duration: durationSec,
        playbackRate: Math.max(0.5, playbackRate),
        position: Math.min(durationSec, Math.max(0, positionSec)),
      });
    } catch {
      // Ignore if browser rejects transient duration/position state
    }
  }

  private ensureCrackle() {
    if (this.crackleSource) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const ch = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      const hiss = (Math.random() * 2 - 1) * 0.008;
      const pop = Math.random() > 0.9993 ? (Math.random() * 2 - 1) * 0.16 : 0;
      ch[i] = hiss + pop;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2500;
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();

    this.crackleCtx = ctx;
    this.crackleGain = gain;
    this.crackleSource = src;
  }

  private updateCrackleOutput(playing: boolean) {
    if (!this.crackleEnabled) {
      if (this.crackleGain && this.crackleCtx) {
        this.crackleGain.gain.setTargetAtTime(0, this.crackleCtx.currentTime, 0.04);
      }
      return;
    }

    if (playing) {
      this.ensureCrackle();
      if (this.crackleCtx && this.crackleCtx.state === 'suspended') {
        void this.crackleCtx.resume().catch(() => {});
      }
      if (this.crackleGain && this.crackleCtx) {
        const level = this.muted ? 0 : Math.min(0.32, Math.max(0.05, this.volume * 0.32));
        this.crackleGain.gain.setTargetAtTime(level, this.crackleCtx.currentTime, 0.05);
      }
    } else if (this.crackleGain && this.crackleCtx) {
      this.crackleGain.gain.setTargetAtTime(0, this.crackleCtx.currentTime, 0.04);
    }
  }

  async loadAndPlay(
    audioUrl: string,
    opts: {
      volume: number;
      muted: boolean;
      crackle: boolean;
      rpm: 33 | 45;
      onTimeUpdate: (sec: number, dur: number) => void;
      onEnded: () => void;
      onError: (msg: string) => void;
    }
  ): Promise<boolean> {
    this.volume = opts.volume;
    this.muted = opts.muted;
    this.crackleEnabled = opts.crackle;
    this.rpm = opts.rpm;
    this.callbacks = {
      onTimeUpdate: opts.onTimeUpdate,
      onEnded: opts.onEnded,
      onError: opts.onError,
    };

    const el = this.ensureAudioElement();

    try {
      if (el.src !== audioUrl) {
        el.src = audioUrl;
        el.currentTime = 0;
      }

      el.playbackRate = this.rpm === 45 ? 1.12 : 1.0;
      el.muted = this.muted;
      el.volume = Math.min(1, Math.max(0, this.volume));
      el.loop = this.loopEnabled;

      await el.play();
      this.updateCrackleOutput(true);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to start audio playback.';
      opts.onError(msg);
      return false;
    }
  }

  pause() {
    if (this.audio) {
      this.audio.pause();
    }
    this.updateCrackleOutput(false);
  }

  seek(sec: number) {
    if (this.audio) {
      const safe = Math.max(0, sec);
      this.audio.currentTime = safe;
      const dur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : 0;
      this.syncMediaPosition(safe, dur, this.audio.playbackRate || 1);
    }
  }

  setLoop(loop: boolean) {
    this.loopEnabled = loop;
    if (this.audio) {
      this.audio.loop = loop;
    }
  }

  setVolume(val: number, muted: boolean) {
    this.volume = Math.min(1, Math.max(0, val));
    this.muted = muted;
    if (this.audio) {
      this.audio.muted = muted;
      this.audio.volume = this.volume;
    }
    this.updateCrackleOutput(Boolean(this.audio && !this.audio.paused));
  }

  setCrackle(enabled: boolean, isPlaying: boolean) {
    this.crackleEnabled = enabled;
    this.updateCrackleOutput(isPlaying);
  }

  setRpm(rpm: 33 | 45) {
    this.rpm = rpm;
    if (this.audio) {
      this.audio.playbackRate = rpm === 45 ? 1.12 : 1.0;
      const dur =
        Number.isFinite(this.audio.duration) && this.audio.duration > 0
          ? this.audio.duration
          : 0;
      this.syncMediaPosition(this.audio.currentTime || 0, dur, this.audio.playbackRate);
    }
  }

  getMetrics(isPlaying: boolean): AudioMetrics {
    if (!isPlaying) {
      this.bins.fill(0);
      return { bins: this.bins, bassEnergy: 0, midEnergy: 0, overallEnergy: 0 };
    }
    // Lightweight ambient playback level indicator (avoids routing song <audio> through AudioContext)
    const t = performance.now() / 1000;
    const speed = this.rpm === 45 ? 1.12 : 1.0;
    let total = 0;
    for (let i = 0; i < 20; i++) {
      const wave =
        0.42 +
        0.28 * Math.sin(t * 4.2 * speed + i * 0.65) +
        0.18 * Math.sin(t * 7.5 * speed - i * 0.4);
      const val = Math.max(20, Math.min(230, Math.round(wave * 255)));
      this.bins[i] = val;
      total += val;
    }
    const bass = (this.bins[0] + this.bins[1] + this.bins[2] + this.bins[3]) / (4 * 255);
    const mid = (this.bins[4] + this.bins[5] + this.bins[6] + this.bins[7]) / (4 * 255);
    return {
      bins: this.bins,
      bassEnergy: bass * 0.4,
      midEnergy: mid,
      overallEnergy: total / (20 * 255),
    };
  }

  dispose() {
    this.pause();
    if (this.crackleSource) {
      try {
        this.crackleSource.stop();
      } catch {
        // Ignore
      }
      this.crackleSource = null;
    }
    if (this.crackleCtx) {
      void this.crackleCtx.close();
      this.crackleCtx = null;
    }
    this.crackleGain = null;
    this.audio = null;
  }
}

export const musicPlayer = new RealMusicPlayer();
