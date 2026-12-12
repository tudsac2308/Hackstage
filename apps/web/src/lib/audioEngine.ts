/**
 * Web Audio + HTML5 Audio preview engine for HookLab.
 * Plays real uploaded/API audio when available, or synthesizes a lush atmospheric
 * BPM-synced chord & pulse preview so hooks and Demo Mode sound alive out of the box.
 */

class HookAudioEngine {
  private ctx: AudioContext | null = null;
  private htmlAudio: HTMLAudioElement | null = null;
  private beatTimer: number | null = null;
  private rafId: number | null = null;
  private isPlaying = false;
  private muted = false;
  private startWallTime = 0;
  private rangeStart = 0;
  private rangeEnd = 12;
  private onTimeUpdate: ((t: number) => void) | null = null;
  private onEnded: (() => void) | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.htmlAudio) {
      this.htmlAudio.muted = muted;
    }
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.beatTimer !== null) {
      window.clearInterval(this.beatTimer);
      this.beatTimer = null;
    }
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.htmlAudio) {
      try {
        this.htmlAudio.pause();
      } catch {
        // Ignore pause error
      }
      this.htmlAudio = null;
    }
  }

  public playInterval(options: {
    audioUrl?: string;
    start: number;
    end: number;
    bpm?: number;
    muted?: boolean;
    onTimeUpdate?: (currentSec: number) => void;
    onEnded?: () => void;
  }): void {
    this.stop();
    this.isPlaying = true;
    this.muted = Boolean(options.muted);
    this.rangeStart = Math.max(0, options.start);
    this.rangeEnd = Math.max(this.rangeStart + 1, options.end);
    this.onTimeUpdate = options.onTimeUpdate ?? null;
    this.onEnded = options.onEnded ?? null;

    const canUseRealAudio =
      Boolean(options.audioUrl) &&
      (options.audioUrl!.startsWith('blob:') ||
        options.audioUrl!.startsWith('http://') ||
        options.audioUrl!.startsWith('https://'));

    if (canUseRealAudio) {
      const audio = new Audio(options.audioUrl);
      audio.muted = this.muted;
      audio.currentTime = this.rangeStart;
      this.htmlAudio = audio;
      audio.play().catch(() => {
        // Fallback to synth loop if browser blocks or file unavailable
        this.startSynthLoop(options.bpm ?? 104);
      });
    } else {
      this.startSynthLoop(options.bpm ?? 104);
    }

    this.startWallTime = performance.now();
    const tick = () => {
      if (!this.isPlaying) return;
      const elapsed = (performance.now() - this.startWallTime) / 1000;
      const current = this.rangeStart + elapsed;
      if (current >= this.rangeEnd) {
        this.onTimeUpdate?.(this.rangeEnd);
        const cb = this.onEnded;
        this.stop();
        cb?.();
        return;
      }
      this.onTimeUpdate?.(current);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private startSynthLoop(bpm: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const safeBpm = Math.max(70, Math.min(160, bpm));
    const beatMs = (60 / safeBpm) * 1000;
    // Melancholic indie-pop progression in A minor / F major / C major / G major
    const chords = [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [261.63, 329.63, 392.0, 493.88],
      [196.0, 246.94, 293.66, 392.0],
    ];
    let step = 0;

    const playBeat = () => {
      if (!this.isPlaying || this.muted || !this.ctx) return;
      const now = this.ctx.currentTime;

      // Soft sub kick on every beat
      const kickOsc = this.ctx.createOscillator();
      const kickGain = this.ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(110, now);
      kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      kickGain.gain.setValueAtTime(0.11, now);
      kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      kickOsc.connect(kickGain).connect(this.ctx.destination);
      kickOsc.start(now);
      kickOsc.stop(now + 0.24);

      // Warm glass pad chord every 4 beats
      if (step % 4 === 0) {
        const chord = chords[Math.floor(step / 4) % chords.length];
        chord.forEach((freq) => {
          if (!this.ctx) return;
          const osc = this.ctx.createOscillator();
          const filter = this.ctx.createBiquadFilter();
          const gain = this.ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(1150, now);
          gain.gain.setValueAtTime(0.001, now);
          gain.gain.linearRampToValueAtTime(0.028, now + 0.15);
          gain.gain.exponentialRampToValueAtTime(0.001, now + (beatMs * 3.8) / 1000);
          osc.connect(filter).connect(gain).connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + (beatMs * 3.9) / 1000);
        });
      }
      step += 1;
    };

    playBeat();
    this.beatTimer = window.setInterval(playBeat, beatMs);
  }
}

export const hookAudioEngine = new HookAudioEngine();
