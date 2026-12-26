export type DisplayLayoutMode = 'split' | 'video' | 'orders' | 'offers';
export type DisplayTheme = 'dark_tv' | 'light_bistro';
export type AmbientMood = 'acoustic' | 'himalayan' | 'lofi';

export interface YouTubeItem {
  id: string;
  title: string;
  url: string;
  videoId?: string;
  playlistId?: string;
  active: boolean;
}

export interface OfflineMediaMeta {
  id: string;
  kind: 'video' | 'audio';
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  addedAt: string;
  active: boolean;
}

export interface PromoOfferSlide {
  id: string;
  title: string;
  titleNp: string;
  subtitle: string;
  priceTag: string;
  couponCode?: string;
  imageUrl: string;
  durationSec: number;
  active: boolean;
}

export interface DisplayConfig {
  layout: DisplayLayoutMode;
  theme: DisplayTheme;
  videoSource: 'youtube' | 'offline' | 'mixed';
  videoMuted: boolean;
  videoVolume: number; // 0-1
  musicSource: 'offline' | 'ambient' | 'off';
  ambientMood: AmbientMood;
  musicVolume: number; // 0-1
  musicShuffle: boolean;
  musicLoop: boolean;
  autoIncludeCoupons: boolean;
  offerRotationSec: number;
  showClock: boolean;
  showTicker: boolean;
  tickerText: string;
  showQrCard: boolean;
  qrTarget: 'storefront' | 'kiosk' | 'table_4';
  announceReadyVoice: boolean;
  kioskIdleSec: number; // 0 = never
  youtubeItems: YouTubeItem[];
  offlineVideos: OfflineMediaMeta[];
  offlineAudio: OfflineMediaMeta[];
  offers: PromoOfferSlide[];
  updatedAt: number;
}

export const DISPLAY_CONFIG_KEY = 'greenleaf_public_display_v1';
const DISPLAY_CHANNEL_NAME = 'greenleaf_display_sync_v1';
const IDB_NAME = 'greenleaf_display_media_db';
const IDB_VERSION = 1;
const IDB_STORE = 'mediaBlobs';

export const DEFAULT_OFFERS: PromoOfferSlide[] = [
  {
    id: 'offer-momo-combo',
    title: 'Momo & Masala Chiya Combo',
    titleNp: 'मःम र मसला चिया कम्बो',
    subtitle: 'Hand-pleated buff or veg steam momo with spiced Himalayan tea.',
    priceTag: 'NPR 390',
    couponCode: 'MORNING10',
    imageUrl: '/src/assets/images/dish_momo_chiya_combo_1798023333914.jpg',
    durationSec: 10,
    active: true,
  },
  {
    id: 'offer-dal-bhat',
    title: 'Authentic Nepali Thali Set',
    titleNp: 'नेपाली दाल भात थाली सेट',
    subtitle: 'Organic lentils, gundruk, seasonal tarkari, ghee, and homemade achar.',
    priceTag: 'NPR 650',
    imageUrl: '/src/assets/images/dish_dal_bhat_thali_1798023333133.jpg',
    durationSec: 10,
    active: true,
  },
  {
    id: 'offer-himalayan-breakfast',
    title: 'Himalayan Morning Feast',
    titleNp: 'हिमाली ब्रेकफास्ट कम्बो',
    subtitle: 'Fresh sourdough, organic eggs, sel roti, and honey oat flat white.',
    priceTag: 'NPR 780',
    couponCode: 'MORNING10',
    imageUrl: '/src/assets/images/dish_himalayan_breakfast_1798023334517.jpg',
    durationSec: 10,
    active: true,
  },
  {
    id: 'offer-sel-roti',
    title: 'Fresh Sel Roti & Aalu Dum',
    titleNp: 'ताजा सेल रोटी र आलु दम',
    subtitle: 'Crispy traditional rice rings served warm every morning till noon.',
    priceTag: 'NPR 320',
    imageUrl: '/src/assets/images/dish_sel_roti_1798023333082.jpg',
    durationSec: 10,
    active: true,
  },
];

export const DEFAULT_DISPLAY_CONFIG: DisplayConfig = {
  layout: 'split',
  theme: 'dark_tv',
  videoSource: 'mixed',
  videoMuted: true,
  videoVolume: 0.7,
  musicSource: 'ambient',
  ambientMood: 'himalayan',
  musicVolume: 0.35,
  musicShuffle: false,
  musicLoop: true,
  autoIncludeCoupons: true,
  offerRotationSec: 10,
  showClock: true,
  showTicker: true,
  tickerText:
    'स्वागतम्! Welcome to Greenleaf Bistro · Scan the TV QR code or tap Kiosk to self-order · Free Wi-Fi available for dine-in guests · Ask about our Nepali Thali & Momo Combos',
  showQrCard: true,
  qrTarget: 'storefront',
  announceReadyVoice: true,
  kioskIdleSec: 90,
  youtubeItems: [],
  offlineVideos: [],
  offlineAudio: [],
  offers: DEFAULT_OFFERS,
  updatedAt: Date.now(),
};

export const DEMO_ORDER_QUEUE: DisplayOrderSummary[] = [
  { id: 'demo-104', orderNumber: 104, fulfillment: 'dine_in', tableNumber: 4, itemCount: 3, status: 'ready', updatedAtMs: Date.now() },
  { id: 'demo-108', orderNumber: 108, fulfillment: 'pickup', itemCount: 2, status: 'ready', updatedAtMs: Date.now() - 45000 },
  { id: 'demo-109', orderNumber: 109, fulfillment: 'dine_in', tableNumber: 2, itemCount: 4, status: 'preparing', updatedAtMs: Date.now() - 120000 },
  { id: 'demo-110', orderNumber: 110, fulfillment: 'pickup', itemCount: 1, status: 'preparing', updatedAtMs: Date.now() - 180000 },
  { id: 'demo-111', orderNumber: 111, fulfillment: 'dine_in', tableNumber: 7, itemCount: 5, status: 'preparing', updatedAtMs: Date.now() - 240000 },
  { id: 'demo-112', orderNumber: 112, fulfillment: 'pickup', itemCount: 2, status: 'new', updatedAtMs: Date.now() - 30000 },
  { id: 'demo-113', orderNumber: 113, fulfillment: 'delivery', itemCount: 3, status: 'new', updatedAtMs: Date.now() - 60000 },
];

export interface ParsedYouTube {
  videoId?: string;
  playlistId?: string;
  valid: boolean;
}

export function parseYouTubeUrl(input: string): ParsedYouTube {
  const raw = input.trim();
  if (!raw) return { valid: false };

  // Bare 11-char video ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(raw)) {
    return { videoId: raw, valid: true };
  }

  try {
    const normalized = raw.startsWith('http') ? raw : `https://${raw}`;
    const url = new URL(normalized);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    const playlistId = url.searchParams.get('list') || undefined;

    if (host === 'youtu.be') {
      const id = url.pathname.replace('/', '').split('/')[0];
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return { videoId: id, playlistId, valid: true };
      }
    }

    if (host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) {
      const vParam = url.searchParams.get('v');
      if (vParam && /^[a-zA-Z0-9_-]{11}$/.test(vParam)) {
        return { videoId: vParam, playlistId, valid: true };
      }
      const pathParts = url.pathname.split('/').filter(Boolean);
      const markerIdx = pathParts.findIndex((p) => p === 'embed' || p === 'shorts' || p === 'live' || p === 'v');
      if (markerIdx >= 0 && pathParts[markerIdx + 1]) {
        const candidate = pathParts[markerIdx + 1];
        if (/^[a-zA-Z0-9_-]{11}$/.test(candidate)) {
          return { videoId: candidate, playlistId, valid: true };
        }
      }
      if (playlistId) {
        return { playlistId, valid: true };
      }
    }
  } catch {
    return { valid: false };
  }

  return { valid: false };
}

export function buildYouTubeEmbedUrl(
  item: YouTubeItem,
  opts: { muted: boolean; autoplay: boolean; loop: boolean }
): string | null {
  const muted = opts.muted ? 1 : 0;
  const autoplay = opts.autoplay ? 1 : 0;
  const loop = opts.loop ? 1 : 0;

  if (item.videoId) {
    const params = new URLSearchParams({
      autoplay: String(autoplay),
      mute: String(muted),
      loop: String(loop),
      playlist: item.playlistId || item.videoId,
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      controls: '1',
      iv_load_policy: '3',
    });
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(item.videoId)}?${params.toString()}`;
  }

  if (item.playlistId) {
    const params = new URLSearchParams({
      listType: 'playlist',
      list: item.playlistId,
      autoplay: String(autoplay),
      mute: String(muted),
      loop: String(loop),
      rel: '0',
      modestbranding: '1',
      playsinline: '1',
      controls: '1',
    });
    return `https://www.youtube-nocookie.com/embed/videoseries?${params.toString()}`;
  }

  return null;
}

export function loadDisplayConfig(): DisplayConfig {
  try {
    const raw = localStorage.getItem(DISPLAY_CONFIG_KEY);
    if (!raw) return DEFAULT_DISPLAY_CONFIG;
    const parsed = JSON.parse(raw) as Partial<DisplayConfig>;
    return {
      ...DEFAULT_DISPLAY_CONFIG,
      ...parsed,
      youtubeItems: Array.isArray(parsed.youtubeItems)
        ? parsed.youtubeItems.filter((y) => y.id !== 'yt-sample-cafe' && y.videoId !== 'UTbQ2J5P4X8')
        : DEFAULT_DISPLAY_CONFIG.youtubeItems,
      offlineVideos: Array.isArray(parsed.offlineVideos) ? parsed.offlineVideos : [],
      offlineAudio: Array.isArray(parsed.offlineAudio) ? parsed.offlineAudio : [],
      offers:
        Array.isArray(parsed.offers) && parsed.offers.length > 0
          ? parsed.offers
          : DEFAULT_OFFERS,
    };
  } catch {
    return DEFAULT_DISPLAY_CONFIG;
  }
}

export function saveDisplayConfig(cfg: DisplayConfig): DisplayConfig {
  const stamped: DisplayConfig = { ...cfg, updatedAt: Date.now() };
  try {
    localStorage.setItem(DISPLAY_CONFIG_KEY, JSON.stringify(stamped));
  } catch {
    // Storage quota exceeded or disabled
  }
  broadcastDisplayMessage({ type: 'config', config: stamped });
  return stamped;
}

export interface DisplayOrderSummary {
  id: string;
  orderNumber: number;
  fulfillment: 'dine_in' | 'pickup' | 'delivery';
  tableNumber?: number;
  itemCount: number;
  status: 'new' | 'preparing' | 'ready' | 'served' | 'cancelled';
  updatedAtMs: number;
}

export type DisplaySyncMessage =
  | { type: 'config'; config: DisplayConfig }
  | { type: 'orders'; orders: DisplayOrderSummary[] }
  | { type: 'media_changed'; kind: 'video' | 'audio' };

export function broadcastDisplayMessage(msg: DisplaySyncMessage): void {
  try {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel(DISPLAY_CHANNEL_NAME);
    ch.postMessage(msg);
    ch.close();
  } catch {
    // Ignore unsupported environments
  }
}

export function subscribeDisplayMessages(handler: (msg: DisplaySyncMessage) => void): () => void {
  try {
    if (typeof BroadcastChannel === 'undefined') return () => {};
    const ch = new BroadcastChannel(DISPLAY_CHANNEL_NAME);
    ch.onmessage = (event) => {
      if (event?.data && typeof event.data === 'object' && 'type' in event.data) {
        handler(event.data as DisplaySyncMessage);
      }
    };
    return () => ch.close();
  } catch {
    return () => {};
  }
}

// ---------- IndexedDB Offline Media Storage ----------

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open media DB'));
  });
}

export async function putOfflineMediaBlob(id: string, blob: Blob): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to store media file'));
    };
  });
}

export async function getOfflineMediaBlob(id: string): Promise<Blob | null> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(id);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as Blob) || null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Failed to read media file'));
    };
  });
}

export async function deleteOfflineMediaBlob(id: string): Promise<void> {
  const db = await openMediaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(id);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to delete media file'));
    };
  });
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
