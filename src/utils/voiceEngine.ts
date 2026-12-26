import type { VoiceLogEntry } from '../types';

class VoiceAnnouncementEngine {
  private queue: Array<{ text: string; kind: VoiceLogEntry['kind'] }> = [];
  private speaking = false;
  private enabled = false;
  private rate = 1.0;
  private volume = 0.85;
  private voiceURI = '';
  private lang: 'en-US' | 'ne-NP' = 'en-US';
  private audioCtx: AudioContext | null = null;
  private onLogCallback: ((entry: VoiceLogEntry) => void) | null = null;

  public setLogger(cb: (entry: VoiceLogEntry) => void) {
    this.onLogCallback = cb;
  }

  public setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) {
      this.ensureAudioContext();
    } else {
      this.stopAll();
    }
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setRate(rate: number) {
    this.rate = Math.min(1.4, Math.max(0.75, rate));
  }

  public setVolume(volume: number) {
    this.volume = Math.min(1, Math.max(0, Number.isFinite(volume) ? volume : 0.85));
  }

  public getVolume(): number {
    return this.volume;
  }

  public setVoiceURI(uri: string) {
    this.voiceURI = uri;
  }

  public setLang(lang: 'en-US' | 'ne-NP') {
    this.lang = lang;
  }

  public getVoicesForLang(lang: 'en-US' | 'ne-NP' = this.lang): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const voices = window.speechSynthesis.getVoices();
    const prefix = lang === 'ne-NP' ? 'ne' : 'en';
    const matched = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
    if (matched.length > 0) return matched;
    const hindiOrEn = voices.filter((v) => v.lang.toLowerCase().startsWith('hi') || v.lang.toLowerCase().startsWith('en'));
    return hindiOrEn.length > 0 ? hindiOrEn : voices;
  }

  public getEnglishVoices(): SpeechSynthesisVoice[] {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
    const voices = window.speechSynthesis.getVoices();
    const preferred = voices.filter((v) => {
      const l = v.lang.toLowerCase();
      return l.startsWith('ne') || l.startsWith('hi') || l.startsWith('en');
    });
    return preferred.length > 0 ? preferred : voices;
  }

  private ensureAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.audioCtx = new AudioCtx();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  private playChime(kind: VoiceLogEntry['kind']) {
    const ctx = this.ensureAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes =
      kind === 'order_ready'
        ? [587.33, 880]
        : kind === 'waiter_call' || kind === 'bill_request'
          ? [523.25, 659.25, 783.99]
          : [440, 659.25];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.11);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.11);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.12 * this.volume), now + idx * 0.11 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.11 + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.11);
      osc.stop(now + idx * 0.11 + 0.28);
    });
  }

  public announce(text: string, kind: VoiceLogEntry['kind'], force = false) {
    const entry: VoiceLogEntry = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      text,
      timestamp: new Date(),
      kind,
    };
    this.onLogCallback?.(entry);

    if (!this.enabled && !force) return;
    this.queue.push({ text, kind });
    void this.processQueue();
  }

  public stopAll() {
    this.queue = [];
    this.speaking = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  private async processQueue() {
    if (this.speaking || this.queue.length === 0) return;
    const next = this.queue.shift();
    if (!next) return;

    this.speaking = true;
    this.playChime(next.kind);

    await new Promise((resolve) => setTimeout(resolve, 360));

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      await new Promise<void>((resolve) => {
        const utterance = new SpeechSynthesisUtterance(next.text);
        const voices = window.speechSynthesis.getVoices();
        const explicitVoice = this.voiceURI ? voices.find((v) => v.voiceURI === this.voiceURI) : undefined;
        const autoNepaliVoice =
          this.lang === 'ne-NP'
            ? voices.find((v) => v.lang.toLowerCase().startsWith('ne')) ||
              voices.find((v) => v.lang.toLowerCase().startsWith('hi-in'))
            : undefined;
        const chosen = explicitVoice || autoNepaliVoice;
        utterance.lang = chosen ? chosen.lang : this.lang === 'ne-NP' ? 'en-IN' : 'en-US';
        if (chosen) utterance.voice = chosen;
        utterance.rate = this.rate;
        utterance.volume = this.volume;
        utterance.pitch = 1.0;

        const safetyTimer = setTimeout(resolve, 12000);
        utterance.onend = () => {
          clearTimeout(safetyTimer);
          resolve();
        };
        utterance.onerror = () => {
          clearTimeout(safetyTimer);
          resolve();
        };

        window.speechSynthesis.speak(utterance);
      });
    }

    this.speaking = false;
    if (this.queue.length > 0) {
      void this.processQueue();
    }
  }
}

export const voiceEngine = new VoiceAnnouncementEngine();

export function requestBrowserNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return Promise.resolve('unsupported');
  }
  return Notification.requestPermission();
}

export function showBrowserNotification(title: string, body: string) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body });
    } catch {
      // Ignore environments restricting Notification constructor
    }
  }
}
