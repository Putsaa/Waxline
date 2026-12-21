import type { SynthProfile, VinylTrack } from '../data/records';

export interface VinylSynthCallbacks {
  onError?: (message: string) => void;
}

class VinylAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private crackleGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private crackleSource: AudioBufferSourceNode | null = null;
  private stepTimer: number | null = null;
  private activeOscs: OscillatorNode[] = [];
  private currentStep = 0;
  private isRunning = false;
  private volume = 0.65;
  private crackleEnabled = true;
  private rpm: 33 | 45 = 33;
  private currentTrack: VinylTrack | null = null;
  private currentProfile: SynthProfile = 'jazz';

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = this.volume * 0.35;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;

      master.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.analyser = analyser;
    }
    return this.ctx;
  }

  private startCrackle(ctx: AudioContext) {
    if (this.crackleSource || !this.masterGain) return;
    // Synthesize soft analog vinyl surface texture in a 2-second loop buffer
    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      const hiss = (Math.random() * 2 - 1) * 0.014;
      const pop = Math.random() > 0.9992 ? (Math.random() * 2 - 1) * 0.28 : 0;
      data[i] = hiss + pop;
    }

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2600;
    filter.Q.value = 0.8;

    const gain = ctx.createGain();
    gain.gain.value = this.crackleEnabled ? 0.32 : 0;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    source.start();

    this.crackleGain = gain;
    this.crackleSource = source;
  }

  private stopActiveVoices() {
    for (const osc of this.activeOscs) {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
        // Ignore already-stopped oscillators
      }
    }
    this.activeOscs = [];
  }

  private triggerChord(track: VinylTrack, profile: SynthProfile) {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = track.chords[this.currentStep % track.chords.length];
    this.currentStep++;

    // 45 RPM speeds tempo and raises pitch slightly like an actual turntable
    const speedRatio = this.rpm === 45 ? 1.18 : 1;
    const beatMs = (60 / track.bpm) * 1000 * 2 / speedRatio;
    const durSec = Math.max(0.8, beatMs / 1000);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = profile === 'citypop' ? 2100 : profile === 'ambient' ? 950 : 1450;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, now);
    const attack = profile === 'ambient' ? 0.45 : 0.06;
    env.gain.linearRampToValueAtTime(0.24, now + attack);
    env.gain.exponentialRampToValueAtTime(0.001, now + durSec * 1.12);

    filter.connect(env);
    env.connect(this.masterGain);

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type =
        profile === 'ambient'
          ? 'sine'
          : profile === 'citypop' && idx === chord.length - 1
            ? 'triangle'
            : idx === 0
              ? 'triangle'
              : 'sine';
      osc.frequency.setValueAtTime(freq * (this.rpm === 45 ? 1.04 : 1), now);
      osc.detune.setValueAtTime((idx - 1.5) * 4, now);
      osc.connect(filter);
      osc.start(now);
      osc.stop(now + durSec * 1.15);
      this.activeOscs.push(osc);
    });

    // Clean stale references
    this.activeOscs = this.activeOscs.slice(-16);
  }

  async play(
    track: VinylTrack,
    profile: SynthProfile,
    opts: { volume: number; crackle: boolean; rpm: 33 | 45 },
    callbacks?: VinylSynthCallbacks
  ): Promise<boolean> {
    this.volume = opts.volume;
    this.crackleEnabled = opts.crackle;
    this.rpm = opts.rpm;
    this.currentTrack = track;
    this.currentProfile = profile;

    try {
      const ctx = this.ensureContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      if (this.masterGain) {
        this.masterGain.gain.setTargetAtTime(this.volume * 0.35, ctx.currentTime, 0.05);
      }
      this.startCrackle(ctx);
      if (this.crackleGain) {
        this.crackleGain.gain.setTargetAtTime(
          this.crackleEnabled ? 0.32 : 0,
          ctx.currentTime,
          0.05
        );
      }

      this.clearSchedule();
      this.isRunning = true;
      this.triggerChord(track, profile);

      const speedRatio = this.rpm === 45 ? 1.18 : 1;
      const intervalMs = Math.round(((60 / track.bpm) * 1000 * 2) / speedRatio);
      this.stepTimer = window.setInterval(() => {
        if (this.isRunning && this.currentTrack) {
          this.triggerChord(this.currentTrack, this.currentProfile);
        }
      }, intervalMs);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Audio playback could not start in this browser.';
      callbacks?.onError?.(msg);
      return false;
    }
  }

  private clearSchedule() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  pause() {
    this.isRunning = false;
    this.clearSchedule();
    this.stopActiveVoices();
    if (this.ctx && this.crackleGain) {
      this.crackleGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  setVolume(val: number) {
    this.volume = val;
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(val * 0.35, this.ctx.currentTime, 0.04);
    }
  }

  setCrackle(enabled: boolean) {
    this.crackleEnabled = enabled;
    if (this.ctx && this.crackleGain && this.isRunning) {
      this.crackleGain.gain.setTargetAtTime(enabled ? 0.32 : 0, this.ctx.currentTime, 0.05);
    }
  }

  setRpm(rpm: 33 | 45) {
    this.rpm = rpm;
    if (this.isRunning && this.currentTrack) {
      void this.play(this.currentTrack, this.currentProfile, {
        volume: this.volume,
        crackle: this.crackleEnabled,
        rpm,
      });
    }
  }

  getFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.analyser || !this.isRunning) return false;
    this.analyser.getByteFrequencyData(target);
    return true;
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
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const vinylAudio = new VinylAudioEngine();
