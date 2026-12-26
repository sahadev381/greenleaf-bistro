import { db, deleteDoc, doc, getDoc, onSnapshot, serverTimestamp, setDoc } from '../firebase';
import type { DisplayConfig, DisplayOrderSummary } from './displayStore';
import type { CustomerScreenPayload, TvPairingDoc } from '../types';

export const TV_PAIR_CODE_KEY = 'greenleaf_tv_pair_code_v1';
export const TV_ACTIVE_HOST_CODE_KEY = 'greenleaf_tv_host_code_v1';
const CUSTOMER_SCREEN_CHANNEL = 'greenleaf_customer_screen_v1';
const CUSTOMER_SCREEN_STORAGE = 'greenleaf_customer_screen_last_v1';

export function isValidPairCode(code: string): boolean {
  return /^[0-9]{6}$/.test(code.trim());
}

export function generateSixDigitCode(): string {
  const num = 100000 + Math.floor(Math.random() * 900000);
  return String(num);
}

export function loadSavedTvPairCode(): string {
  try {
    const val = localStorage.getItem(TV_PAIR_CODE_KEY) || '';
    return isValidPairCode(val) ? val : '';
  } catch {
    return '';
  }
}

export function saveTvPairCode(code: string): void {
  try {
    if (!code) localStorage.removeItem(TV_PAIR_CODE_KEY);
    else if (isValidPairCode(code)) localStorage.setItem(TV_PAIR_CODE_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

export function loadHostPairCode(): string {
  try {
    const val = localStorage.getItem(TV_ACTIVE_HOST_CODE_KEY) || '';
    return isValidPairCode(val) ? val : '';
  } catch {
    return '';
  }
}

export function saveHostPairCode(code: string): void {
  try {
    if (!code) localStorage.removeItem(TV_ACTIVE_HOST_CODE_KEY);
    else if (isValidPairCode(code)) localStorage.setItem(TV_ACTIVE_HOST_CODE_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Strip device-local IndexedDB media arrays so Firestore only stores cloud-safe signage config.
 */
function stripLocalMedia(cfg: DisplayConfig) {
  return {
    layout: cfg.layout,
    theme: cfg.theme,
    videoSource: cfg.videoSource,
    videoMuted: cfg.videoMuted,
    videoVolume: Math.min(1, Math.max(0, cfg.videoVolume)),
    musicSource: cfg.musicSource,
    ambientMood: cfg.ambientMood,
    musicVolume: Math.min(1, Math.max(0, cfg.musicVolume)),
    musicShuffle: cfg.musicShuffle,
    musicLoop: cfg.musicLoop,
    autoIncludeCoupons: cfg.autoIncludeCoupons,
    offerRotationSec: Math.min(120, Math.max(3, Math.round(cfg.offerRotationSec || 10))),
    showClock: cfg.showClock,
    showTicker: cfg.showTicker,
    tickerText: (cfg.tickerText || '').slice(0, 500),
    showQrCard: cfg.showQrCard,
    qrTarget: cfg.qrTarget,
    announceReadyVoice: cfg.announceReadyVoice,
    kioskIdleSec: Math.min(600, Math.max(0, Math.round(cfg.kioskIdleSec || 0))),
    youtubeItems: (cfg.youtubeItems || []).slice(0, 25),
    offers: (cfg.offers || []).slice(0, 25),
    updatedAt: Date.now(),
  };
}

export async function pushDisplayConfigToCloud(cfg: DisplayConfig): Promise<boolean> {
  try {
    await setDoc(doc(db, 'settings', 'display'), stripLocalMedia(cfg));
    return true;
  } catch (err) {
    console.warn('Could not sync TV display config to Firestore:', err);
    return false;
  }
}

export async function fetchDisplayConfigFromCloud(): Promise<Partial<DisplayConfig> | null> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'display'));
    if (!snap.exists()) return null;
    return snap.data() as Partial<DisplayConfig>;
  } catch {
    return null;
  }
}

export function subscribeDisplayConfigCloud(
  onUpdate: (cloudCfg: Partial<DisplayConfig>) => void
): () => void {
  try {
    return onSnapshot(
      doc(db, 'settings', 'display'),
      (snap) => {
        if (snap.exists()) {
          onUpdate(snap.data() as Partial<DisplayConfig>);
        }
      },
      () => {
        // Silently degrade if offline or blocked
      }
    );
  } catch {
    return () => {};
  }
}

/**
 * Publish a strictly PII-free order token list to `tvPairings/{pairCode}` from a staff device.
 */
export async function publishTvPairingTokens(
  pairCode: string,
  restaurantName: string,
  orders: DisplayOrderSummary[]
): Promise<boolean> {
  if (!isValidPairCode(pairCode)) return false;
  try {
    const tokens = orders.slice(0, 40).map((o) => {
      const base: {
        id: string;
        orderNumber: number;
        fulfillment: 'dine_in' | 'pickup' | 'delivery';
        itemCount: number;
        status: 'new' | 'preparing' | 'ready' | 'served' | 'cancelled';
        updatedAtMs: number;
        tableNumber?: number;
      } = {
        id: String(o.id),
        orderNumber: Number(o.orderNumber),
        fulfillment: o.fulfillment,
        itemCount: Math.max(0, Math.round(o.itemCount)),
        status: o.status,
        updatedAtMs: Number(o.updatedAtMs || Date.now()),
      };
      if (typeof o.tableNumber === 'number' && Number.isFinite(o.tableNumber)) {
        base.tableNumber = o.tableNumber;
      }
      return base;
    });

    await setDoc(doc(db, 'tvPairings', pairCode), {
      pairCode,
      restaurantName: (restaurantName || 'Greenleaf Bistro').slice(0, 80),
      active: true,
      tokens,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
    return true;
  } catch (err) {
    console.warn('Failed to publish TV pairing tokens:', err);
    return false;
  }
}

export async function revokeTvPairing(pairCode: string): Promise<void> {
  if (!isValidPairCode(pairCode)) return;
  try {
    await deleteDoc(doc(db, 'tvPairings', pairCode));
  } catch {
    // Ignore errors
  }
}

/**
 * Subscribe a standalone Smart TV to a single exact 6-digit pairing document.
 */
export function subscribeTvPairing(
  pairCode: string,
  onDoc: (data: TvPairingDoc | null) => void,
  onError?: (msg: string) => void
): () => void {
  if (!isValidPairCode(pairCode)) {
    onDoc(null);
    return () => {};
  }
  try {
    return onSnapshot(
      doc(db, 'tvPairings', pairCode),
      (snap) => {
        if (!snap.exists()) {
          onDoc(null);
          return;
        }
        onDoc(snap.data() as TvPairingDoc);
      },
      (err) => {
        onError?.(err.message || 'Unable to connect to pairing code.');
      }
    );
  } catch {
    return () => {};
  }
}

// ---------- Customer-Facing Second Screen BroadcastChannel ----------

export function broadcastCustomerScreen(payload: CustomerScreenPayload): void {
  try {
    localStorage.setItem(CUSTOMER_SCREEN_STORAGE, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
  try {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(CUSTOMER_SCREEN_CHANNEL);
    ch.postMessage(payload);
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

export function loadLastCustomerScreenPayload(): CustomerScreenPayload | null {
  try {
    const raw = localStorage.getItem(CUSTOMER_SCREEN_STORAGE);
    return raw ? (JSON.parse(raw) as CustomerScreenPayload) : null;
  } catch {
    return null;
  }
}

export function subscribeCustomerScreen(
  handler: (payload: CustomerScreenPayload) => void
): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CUSTOMER_SCREEN_STORAGE && e.newValue) {
      try {
        handler(JSON.parse(e.newValue) as CustomerScreenPayload);
      } catch {
        // Ignore parse issues
      }
    }
  };
  window.addEventListener('storage', onStorage);

  let ch: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel(CUSTOMER_SCREEN_CHANNEL);
      ch.onmessage = (event) => {
        if (event?.data && typeof event.data === 'object' && 'mode' in event.data) {
          handler(event.data as CustomerScreenPayload);
        }
      };
    }
  } catch {
    ch = null;
  }

  return () => {
    window.removeEventListener('storage', onStorage);
    ch?.close();
  };
}
