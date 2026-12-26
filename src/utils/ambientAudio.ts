import type { AmbientMood } from './displayStore';

/**
 * Offline synthesized cafe lounge soundscape generator using the Web Audio API.
 * Plays gentle evolving chord pads and soft chimes without requiring internet or MP3 files.
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timer: number | null = null;
  private running = false;
  private mood: AmbientMood = 'himalayan';
  private step = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    if (this.ctx && this.masterGain && this.running) {
      this.masterGain.gain.setTargetAtTime(clamped * 0.22, this.ctx.currentTime, 0.25);
    }
  }

  public start(mood: AmbientMood, volume: number): boolean {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return false;

    this.mood = mood;
    this.running = true;
    const clamped = Math.max(0, Math.min(1, volume));
    this.masterGain.gain.setTargetAtTime(clamped * 0.22, ctx.currentTime, 0.4);

    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }

    const triggerNow = () => {
      if (!this.running || !this.ctx || !this.masterGain) return;
      if (this.mood === 'himalayan') this.playHimalayanNote(this.ctx, this.masterGain);
      else if (this.mood === 'lofi') this.playLofiChord(this.ctx, this.masterGain);
      else this.playAcousticChord(this.ctx, this.masterGain);
      this.step += 1;
    };

    triggerNow();
    const intervalMs = mood === 'himalayan' ? 4200 : mood === 'lofi' ? 3800 : 3400;
    this.timer = window.setInterval(triggerNow, intervalMs);
    return true;
  }

  public setMood(mood: AmbientMood, volume: number): void {
    this.mood = mood;
    if (this.running) {
      this.start(mood, volume);
    }
  }

  public stop(): void {
    this.running = false;
    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25);
    }
  }

  private playHimalayanNote(ctx: AudioContext, dest: AudioNode): void {
    const scale = [174.61, 220.0, 261.63, 293.66, 329.63, 392.0, 440.0];
    const base = scale[this.step % scale.length];
    const now = ctx.currentTime;

    [1, 2.71, 4.1].forEach((harmonic, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = base * harmonic;
      const peak = idx === 0 ? 0.35 : idx === 1 ? 0.12 : 0.05;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(peak, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + (idx === 0 ? 6.5 : 4.2));
      osc.connect(gain);
      gain.connect(dest);
      osc.start(now);
      osc.stop(now + 6.8);
    });
  }

  private playLofiChord(ctx: AudioContext, dest: AudioNode): void {
    const chords = [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0],  // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 349.23], // G7
    ];
    const chord = chords[this.step % chords.length];
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 950;
    filter.connect(dest);

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.value = freq;
      osc.detune.value = (idx % 2 === 0 ? 1 : -1) * 4;
      gain.gain.setValueAtTime(0.0001, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.06 + 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 4.1);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(now + idx * 0.06);
      osc.stop(now + 4.3);
    });
  }

  private playAcousticChord(ctx: AudioContext, dest: AudioNode): void {
    const chords = [
      [196.0, 246.94, 293.66, 392.0],  // G
      [164.81, 246.94, 329.63, 392.0], // Em7
      [130.81, 196.0, 261.63, 329.63], // C
      [146.83, 220.0, 293.66, 369.99], // D
    ];
    const chord = chords[this.step % chords.length];
    const now = ctx.currentTime;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1400;
    filter.connect(dest);

    chord.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const start = now + idx * 0.09;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 3.2);
      osc.connect(gain);
      gain.connect(filter);
      osc.start(start);
      osc.stop(start + 3.4);
    });
  }
}

export const ambientAudio = new AmbientAudioEngine();
