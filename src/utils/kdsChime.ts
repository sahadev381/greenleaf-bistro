import {
  deleteOfflineMediaBlob,
  getOfflineMediaBlob,
  putOfflineMediaBlob,
} from './displayStore';

export type KdsChimePreset =
  | 'bell'
  | 'double_ding'
  | 'marimba'
  | 'urgent_pulse'
  | 'singing_bowl';

export type KdsChimeSelection = KdsChimePreset | `custom:${string}`;

export interface KdsCustomChimeMeta {
  id: string;
  name: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
}

export interface KdsChimeSettings {
  enabled: boolean;
  preset: KdsChimeSelection;
  tableQrPreset: KdsChimeSelection;
  takeawayPreset: KdsChimeSelection;
  alertTableQr: boolean;
  alertTakeaway: boolean;
  volume: number; // 0..1 (chime alert volume)
  voiceVolume: number; // 0..1 (speech announcement volume)
  voiceAlertsEnabled: boolean;
  repeats: 1 | 2 | 3;
  overdueAlert: boolean;
  barBrightShift: boolean;
  customChimes: KdsCustomChimeMeta[];
}

export const KDS_CHIME_STORAGE_KEY = 'greenleaf_kds_chime_settings_v1';
export const MAX_CUSTOM_CHIME_BYTES = 5 * 1024 * 1024; // 5 MB

export const DEFAULT_KDS_CHIME_SETTINGS: KdsChimeSettings = {
  enabled: true,
  preset: 'bell',
  tableQrPreset: 'double_ding',
  takeawayPreset: 'marimba',
  alertTableQr: true,
  alertTakeaway: true,
  volume: 0.65,
  voiceVolume: 0.85,
  voiceAlertsEnabled: true,
  repeats: 1,
  overdueAlert: true,
  barBrightShift: true,
  customChimes: [],
};

export const KDS_CHIME_PRESETS: Array<{
  id: KdsChimePreset;
  label: string;
  desc: string;
}> = [
  { id: 'bell', label: 'Service Bell', desc: 'Classic metallic restaurant pass bell' },
  { id: 'double_ding', label: 'Double Ding', desc: 'Bright two-note kitchen chime' },
  { id: 'marimba', label: 'Warm Marimba', desc: 'Ascending cafe triad tone' },
  { id: 'singing_bowl', label: 'Singing Bowl', desc: 'Resonant Himalayan harmonic chime' },
  { id: 'urgent_pulse', label: 'Urgent Rush', desc: 'Punchy 3-pulse noisy kitchen alert' },
];

let sharedCtx: AudioContext | null = null;
const audioUrlCache = new Map<string, string>();

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!sharedCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === 'suspended') {
    void sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

function scheduleTone(
  ctx: AudioContext,
  startAt: number,
  freq: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'sine',
  detune = 0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  if (detune) osc.detune.setValueAtTime(detune, startAt);

  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.04);
}

function playSinglePreset(
  ctx: AudioContext,
  preset: KdsChimePreset,
  startAt: number,
  volume: number,
  pitchMul: number
) {
  const v = Math.max(0.0, Math.min(1, volume));
  if (v <= 0.005) return 0.1;

  if (preset === 'bell') {
    const base = 1046.5 * pitchMul;
    scheduleTone(ctx, startAt, base, 0.95, 0.24 * v, 'triangle');
    scheduleTone(ctx, startAt, base * 2.0, 0.72, 0.11 * v, 'sine');
    scheduleTone(ctx, startAt, base * 2.756, 0.48, 0.07 * v, 'sine');
    scheduleTone(ctx, startAt, base * 4.07, 0.24, 0.04 * v, 'sine');
    return 1.05;
  }

  if (preset === 'double_ding') {
    scheduleTone(ctx, startAt, 880 * pitchMul, 0.38, 0.22 * v, 'sine');
    scheduleTone(ctx, startAt, 1760 * pitchMul, 0.22, 0.06 * v, 'triangle');
    scheduleTone(ctx, startAt + 0.16, 1174.66 * pitchMul, 0.55, 0.24 * v, 'sine');
    scheduleTone(ctx, startAt + 0.16, 2349.32 * pitchMul, 0.28, 0.07 * v, 'triangle');
    return 0.78;
  }

  if (preset === 'marimba') {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      scheduleTone(ctx, startAt + idx * 0.09, n * pitchMul, 0.36, 0.2 * v, 'triangle');
      scheduleTone(ctx, startAt + idx * 0.09, n * 2 * pitchMul, 0.14, 0.05 * v, 'sine');
    });
    return 0.72;
  }

  if (preset === 'singing_bowl') {
    const base = 392 * pitchMul;
    scheduleTone(ctx, startAt, base, 1.85, 0.24 * v, 'sine');
    scheduleTone(ctx, startAt, base * 1.004, 1.85, 0.16 * v, 'sine', 6);
    scheduleTone(ctx, startAt, base * 2.71, 1.1, 0.08 * v, 'sine');
    scheduleTone(ctx, startAt, base * 4.88, 0.55, 0.03 * v, 'sine');
    return 1.9;
  }

  // urgent_pulse
  [0, 0.18, 0.36].forEach((offset) => {
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(740 * pitchMul, startAt + offset);
    osc.frequency.exponentialRampToValueAtTime(987.77 * pitchMul, startAt + offset + 0.1);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, startAt + offset);
    gain.gain.setValueAtTime(0.0001, startAt + offset);
    gain.gain.exponentialRampToValueAtTime(0.18 * v, startAt + offset + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + offset + 0.13);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(startAt + offset);
    osc.stop(startAt + offset + 0.16);
  });
  return 0.62;
}

async function resolveCustomAudioUrl(id: string): Promise<string | null> {
  const cached = audioUrlCache.get(id);
  if (cached) return cached;
  try {
    const blob = await getOfflineMediaBlob(id);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    audioUrlCache.set(id, url);
    return url;
  } catch {
    return null;
  }
}

async function playCustomAudioClip(id: string, volume: number, repeats: number): Promise<boolean> {
  const url = await resolveCustomAudioUrl(id);
  if (!url) return false;
  const clampedVol = Math.max(0, Math.min(1, volume));
  const count = Math.max(1, Math.min(3, repeats));

  return new Promise<boolean>((resolve) => {
    let remaining = count;
    const playOnce = () => {
      if (remaining <= 0) {
        resolve(true);
        return;
      }
      remaining -= 1;
      const audio = new Audio(url);
      audio.volume = clampedVol;
      audio.onended = () => {
        if (remaining > 0) window.setTimeout(playOnce, 180);
        else resolve(true);
      };
      audio.onerror = () => resolve(false);
      void audio.play().catch(() => resolve(false));
    };
    playOnce();
  });
}

export async function saveCustomKdsChimeFile(file: File): Promise<KdsCustomChimeMeta> {
  if (!file.type.startsWith('audio/') && !/\.(mp3|wav|ogg|m4a|webm)$/i.test(file.name)) {
    throw new Error('Select a valid audio file (MP3, WAV, OGG, M4A, or WEBM).');
  }
  if (file.size > MAX_CUSTOM_CHIME_BYTES) {
    throw new Error('Audio clip must be under 5 MB.');
  }
  const id = `kds-chime-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  await putOfflineMediaBlob(id, file);
  const url = URL.createObjectURL(file);
  audioUrlCache.set(id, url);
  return {
    id,
    name: file.name.replace(/\.[^.]+$/, '').slice(0, 48) || 'Custom Chime',
    fileName: file.name,
    mimeType: file.type || 'audio/mpeg',
    sizeBytes: file.size,
    addedAt: new Date().toISOString(),
  };
}

export async function deleteCustomKdsChimeFile(id: string): Promise<void> {
  const cached = audioUrlCache.get(id);
  if (cached) {
    URL.revokeObjectURL(cached);
    audioUrlCache.delete(id);
  }
  await deleteOfflineMediaBlob(id).catch(() => {});
}

export function testCustomKdsChime(id: string, volume: number, repeats = 1): Promise<boolean> {
  return playCustomAudioClip(id, volume, repeats);
}

export function playKdsChime(
  settings: KdsChimeSettings,
  opts?: {
    preset?: KdsChimeSelection;
    orderKind?: 'table_qr' | 'takeaway' | 'standard';
    repeats?: number;
    isBarOrder?: boolean;
    isOverdue?: boolean;
  }
): boolean {
  const kindPreset: KdsChimeSelection =
    opts?.orderKind === 'table_qr'
      ? settings.tableQrPreset
      : opts?.orderKind === 'takeaway'
        ? settings.takeawayPreset
        : settings.preset;

  const selection: KdsChimeSelection = opts?.isOverdue
    ? 'urgent_pulse'
    : (opts?.preset ?? kindPreset);
  const repeats = opts?.repeats ?? settings.repeats;

  if (typeof selection === 'string' && selection.startsWith('custom:')) {
    const customId = selection.slice('custom:'.length);
    void playCustomAudioClip(customId, settings.volume, repeats).then((ok) => {
      if (!ok) {
        // Fallback to classic bell if blob was evicted or blocked
        const ctx = getAudioContext();
        if (ctx) playSinglePreset(ctx, 'bell', ctx.currentTime + 0.02, settings.volume, 1.0);
      }
    });
    return true;
  }

  const ctx = getAudioContext();
  if (!ctx) return false;

  const builtInPreset = KDS_CHIME_PRESETS.some((p) => p.id === selection)
    ? (selection as KdsChimePreset)
    : 'bell';
  const pitchMul = opts?.isBarOrder && settings.barBrightShift ? 1.18 : 1.0;

  let cursor = ctx.currentTime + 0.02;
  for (let i = 0; i < Math.max(1, Math.min(3, repeats)); i++) {
    const dur = playSinglePreset(ctx, builtInPreset, cursor, settings.volume, pitchMul);
    cursor += Math.min(dur, 0.85) + 0.22;
  }
  return true;
}

export function unlockKdsAudio(): boolean {
  return Boolean(getAudioContext());
}

export function loadKdsChimeSettings(): KdsChimeSettings {
  try {
    const raw = localStorage.getItem(KDS_CHIME_STORAGE_KEY);
    if (!raw) return DEFAULT_KDS_CHIME_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<KdsChimeSettings>;
    const customChimes = Array.isArray(parsed.customChimes) ? parsed.customChimes : [];
    const customIdSet = new Set(customChimes.map((c) => `custom:${c.id}`));
    const validOf = (val: unknown, fallback: KdsChimeSelection): KdsChimeSelection => {
      if (typeof val !== 'string') return fallback;
      if (KDS_CHIME_PRESETS.some((p) => p.id === val)) return val as KdsChimePreset;
      if (customIdSet.has(val)) return val as KdsChimeSelection;
      return fallback;
    };
    const repeats: 1 | 2 | 3 =
      parsed.repeats === 2 || parsed.repeats === 3 ? parsed.repeats : 1;
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      preset: validOf(parsed.preset, DEFAULT_KDS_CHIME_SETTINGS.preset),
      tableQrPreset: validOf(parsed.tableQrPreset, DEFAULT_KDS_CHIME_SETTINGS.tableQrPreset),
      takeawayPreset: validOf(parsed.takeawayPreset, DEFAULT_KDS_CHIME_SETTINGS.takeawayPreset),
      alertTableQr: typeof parsed.alertTableQr === 'boolean' ? parsed.alertTableQr : true,
      alertTakeaway: typeof parsed.alertTakeaway === 'boolean' ? parsed.alertTakeaway : true,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.65,
      voiceVolume:
        typeof parsed.voiceVolume === 'number' && Number.isFinite(parsed.voiceVolume)
          ? Math.max(0, Math.min(1, parsed.voiceVolume))
          : 0.85,
      voiceAlertsEnabled:
        typeof parsed.voiceAlertsEnabled === 'boolean' ? parsed.voiceAlertsEnabled : true,
      repeats,
      overdueAlert: typeof parsed.overdueAlert === 'boolean' ? parsed.overdueAlert : true,
      barBrightShift: typeof parsed.barBrightShift === 'boolean' ? parsed.barBrightShift : true,
      customChimes,
    };
  } catch {
    return DEFAULT_KDS_CHIME_SETTINGS;
  }
}

export function saveKdsChimeSettings(next: KdsChimeSettings) {
  try {
    localStorage.setItem(KDS_CHIME_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}
