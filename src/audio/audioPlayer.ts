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

class RealMusicPlayer {
  private audio: HTMLAudioElement | null = null;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private masterGain: GainNode | null = null;
  private crackleGain: GainNode | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private bins = new Uint8Array(new ArrayBuffer(32));
  private volume = 0.78;
  private muted = false;
  private crackleEnabled = false;
  private rpm: 33 | 45 = 33;
  private callbacks: PlaybackCallbacks | null = null;

  private ensureAudioElement(): HTMLAudioElement {
    if (!this.audio) {
      const el = new Audio();
      el.crossOrigin = 'anonymous';
      el.preload = 'auto';

      const emitTime = () => {
        const dur =
          Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
        this.callbacks?.onTimeUpdate(el.currentTime || 0, dur);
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

  private ensureWebAudio(el: HTMLAudioElement) {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();

      const source = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : this.volume;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.78;

      source.connect(gain);
      gain.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.sourceNode = source;
      this.masterGain = gain;
      this.analyser = analyser;
    }
  }

  private ensureCrackle() {
    if (!this.ctx || !this.masterGain || this.crackleSource) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const ch = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      const hiss = (Math.random() * 2 - 1) * 0.008;
      const pop = Math.random() > 0.9993 ? (Math.random() * 2 - 1) * 0.16 : 0;
      ch[i] = hiss + pop;
    }

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2500;
    filter.Q.value = 0.9;

    const gain = this.ctx.createGain();
    gain.gain.value = this.crackleEnabled ? 0.28 : 0;

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();

    this.crackleGain = gain;
    this.crackleSource = src;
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
      this.ensureWebAudio(el);
      if (this.ctx && this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
      this.ensureCrackle();
      if (this.crackleGain && this.ctx) {
        this.crackleGain.gain.setTargetAtTime(
          this.crackleEnabled ? 0.28 : 0,
          this.ctx.currentTime,
          0.04
        );
      }

      if (el.src !== audioUrl) {
        el.src = audioUrl;
        el.currentTime = 0;
      }

      el.playbackRate = this.rpm === 45 ? 1.12 : 1.0;
      el.volume = 1;
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(
          this.muted ? 0 : this.volume,
          this.ctx.currentTime,
          0.03
        );
      } else {
        el.volume = this.muted ? 0 : this.volume;
      }

      await el.play();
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
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  seek(sec: number) {
    if (this.audio) {
      this.audio.currentTime = Math.max(0, sec);
    }
  }

  setVolume(val: number, muted: boolean) {
    this.volume = val;
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : val, this.ctx.currentTime, 0.03);
    } else if (this.audio) {
      this.audio.volume = muted ? 0 : val;
    }
  }

  setCrackle(enabled: boolean, isPlaying: boolean) {
    this.crackleEnabled = enabled;
    if (this.crackleGain && this.ctx) {
      this.crackleGain.gain.setTargetAtTime(
        enabled && isPlaying ? 0.28 : 0,
        this.ctx.currentTime,
        0.05
      );
    }
  }

  setRpm(rpm: 33 | 45) {
    this.rpm = rpm;
    if (this.audio) {
      this.audio.playbackRate = rpm === 45 ? 1.12 : 1.0;
    }
  }

  getMetrics(isPlaying: boolean): AudioMetrics {
    if (!this.analyser || !isPlaying) {
      this.bins.fill(0);
      return { bins: this.bins, bassEnergy: 0, midEnergy: 0, overallEnergy: 0 };
    }
    this.analyser.getByteFrequencyData(this.bins);
    let bass = 0;
    let mid = 0;
    let total = 0;
    for (let i = 0; i < 4; i++) bass += this.bins[i];
    for (let i = 4; i < 12; i++) mid += this.bins[i];
    for (let i = 0; i < 20; i++) total += this.bins[i];
    return {
      bins: this.bins,
      bassEnergy: bass / (4 * 255),
      midEnergy: mid / (8 * 255),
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
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore
      }
      this.sourceNode = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.audio = null;
  }
}

export const musicPlayer = new RealMusicPlayer();
