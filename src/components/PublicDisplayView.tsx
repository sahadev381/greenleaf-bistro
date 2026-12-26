import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Maximize2,
  Minimize2,
  Music,
  Pause,
  Play,
  QrCode,
  Sliders,
  SkipBack,
  SkipForward,
  TabletSmartphone,
  Tag,
  Tv,
  UtensilsCrossed,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { adToBs } from '../utils/nepal';
import { ambientAudio } from '../utils/ambientAudio';
import {
  buildYouTubeEmbedUrl,
  DEMO_ORDER_QUEUE,
  type DisplayConfig,
  type DisplayLayoutMode,
  type DisplayOrderSummary,
  getOfflineMediaBlob,
  loadDisplayConfig,
  type OfflineMediaMeta,
  type PromoOfferSlide,
  saveDisplayConfig,
  subscribeDisplayMessages,
  type YouTubeItem,
} from '../utils/displayStore';
import { DEFAULT_KDS_CHIME_SETTINGS, playKdsChime } from '../utils/kdsChime';
import {
  generateSixDigitCode,
  isValidPairCode,
  loadHostPairCode,
  loadSavedTvPairCode,
  publishTvPairingTokens,
  pushDisplayConfigToCloud,
  revokeTvPairing,
  saveHostPairCode,
  saveTvPairCode,
  subscribeDisplayConfigCloud,
  subscribeTvPairing,
} from '../utils/displayCloudSync';
import { DisplayStudioDrawer } from './DisplayStudioDrawer';
import type { AppView } from '../types';

interface PublicDisplayViewProps {
  onNavigate: (view: AppView) => void;
}

type PlaylistEntry =
  | { source: 'youtube'; item: YouTubeItem }
  | { source: 'offline'; item: OfflineMediaMeta };

export function PublicDisplayView({ onNavigate }: PublicDisplayViewProps) {
  const { orders, coupons, menu, settings, formatMoney, isStaffAuthorized, notify } = useRestaurant();

  const [config, setConfig] = useState<DisplayConfig>(() => loadDisplayConfig());
  const [studioOpen, setStudioOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [now, setNow] = useState(() => new Date());

  // Video playlist state
  const [videoIdx, setVideoIdx] = useState(0);
  const [offlineVideoUrl, setOfflineVideoUrl] = useState<string | null>(null);
  const [offlineVideoError, setOfflineVideoError] = useState(false);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  // Audio / music state
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [audioIdx, setAudioIdx] = useState(0);
  const [offlineAudioUrl, setOfflineAudioUrl] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Offer rotation
  const [offerIdx, setOfferIdx] = useState(0);

  // Cross-tab order snapshots (for unsigned-in TV tab receiving live updates from POS tab)
  const [broadcastOrders, setBroadcastOrders] = useState<DisplayOrderSummary[]>([]);
  const [demoOrders, setDemoOrders] = useState<DisplayOrderSummary[]>(() => DEMO_ORDER_QUEUE);
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [trackInput, setTrackInput] = useState('');
  const prevReadyIdsRef = useRef<Set<string>>(new Set());
  const initializedReadyRef = useRef(false);
  const hideTimerRef = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const [pairedOrders, setPairedOrders] = useState<DisplayOrderSummary[]>([]);
  const [activePairCode, setActivePairCode] = useState<string>(() => {
    try {
      const p = new URLSearchParams(window.location.search).get('pair') || '';
      if (isValidPairCode(p)) {
        saveTvPairCode(p);
        return p;
      }
    } catch {
      // ignore
    }
    return loadSavedTvPairCode();
  });
  const [pairDraft, setPairDraft] = useState('');
  const [pairStatus, setPairStatus] = useState<'idle' | 'connected' | 'missing' | 'error'>('idle');
  const [hostPairCode, setHostPairCode] = useState<string>(() => loadHostPairCode());

  const updateConfig = useCallback(
    (next: DisplayConfig) => {
      const saved = saveDisplayConfig(next);
      setConfig(saved);
      if (isStaffAuthorized) {
        void pushDisplayConfigToCloud(saved);
      }
    },
    [isStaffAuthorized]
  );

  // Subscribe to cloud TV display config & offers from Firestore (preserving device-local offline media)
  useEffect(() => {
    return subscribeDisplayConfigCloud((cloudCfg) => {
      setConfig((prev) => {
        const cloudTs = typeof cloudCfg.updatedAt === 'number' ? cloudCfg.updatedAt : 0;
        if (cloudTs && prev.updatedAt && cloudTs <= prev.updatedAt) return prev;
        return {
          ...prev,
          ...cloudCfg,
          offlineVideos: prev.offlineVideos,
          offlineAudio: prev.offlineAudio,
          youtubeItems: Array.isArray(cloudCfg.youtubeItems) ? cloudCfg.youtubeItems : prev.youtubeItems,
          offers: Array.isArray(cloudCfg.offers) && cloudCfg.offers.length > 0 ? cloudCfg.offers : prev.offers,
        };
      });
    });
  }, []);

  // Subscribe standalone Smart TV to a 6-digit pairing document
  useEffect(() => {
    if (!activePairCode) {
      setPairedOrders([]);
      setPairStatus('idle');
      return;
    }
    return subscribeTvPairing(
      activePairCode,
      (data) => {
        if (!data || !data.active) {
          setPairedOrders([]);
          setPairStatus('missing');
          return;
        }
        setPairStatus('connected');
        setPairedOrders(Array.isArray(data.tokens) ? (data.tokens as DisplayOrderSummary[]) : []);
      },
      () => {
        setPairStatus('error');
      }
    );
  }, [activePairCode]);

  // Clock tick
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Cross-tab live sync for config & orders
  useEffect(() => {
    return subscribeDisplayMessages((msg) => {
      if (msg.type === 'config') {
        setConfig(msg.config);
      } else if (msg.type === 'orders') {
        setBroadcastOrders(msg.orders);
      }
    });
  }, []);

  // Auto-hide controls bar after inactivity unless studio drawer is open
  const wakeControls = useCallback(() => {
    setControlsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => {
      if (!studioOpen) setControlsVisible(false);
    }, 4500);
  }, [studioOpen]);

  useEffect(() => {
    wakeControls();
    return () => {
      if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    };
  }, [wakeControls]);

  // Listen fullscreen changes
  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await (rootRef.current || document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      notify('Fullscreen blocked by browser or iframe sandbox.', 'amber');
    }
  }, [notify]);

  // Real live orders (staff auth, paired Smart TV code, or cross-tab POS broadcast)
  const realLiveOrders: DisplayOrderSummary[] = useMemo(() => {
    if (isStaffAuthorized && orders.length > 0) {
      return orders.slice(0, 40).map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        fulfillment: o.fulfillment,
        tableNumber: o.tableNumber,
        itemCount: o.items.reduce((s, i) => s + i.qty, 0),
        status: o.status,
        updatedAtMs: o.updatedAt?.getTime?.() || Date.now(),
      }));
    }
    if (pairedOrders.length > 0 || pairStatus === 'connected') {
      return pairedOrders;
    }
    return broadcastOrders;
  }, [isStaffAuthorized, orders, pairedOrders, pairStatus, broadcastOrders]);

  const handleGeneratePairCode = useCallback(async () => {
    const code = generateSixDigitCode();
    setHostPairCode(code);
    saveHostPairCode(code);
    const snapshot: DisplayOrderSummary[] = orders.slice(0, 40).map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      fulfillment: o.fulfillment,
      tableNumber: o.tableNumber,
      itemCount: o.items.reduce((s, i) => s + i.qty, 0),
      status: o.status,
      updatedAtMs: o.updatedAt?.getTime?.() || Date.now(),
    }));
    const ok = await publishTvPairingTokens(code, settings.restaurantName, snapshot);
    if (ok) notify(`TV Pairing Code ${code} active & streaming live.`);
    else notify('Could not publish pairing code. Check connection.', 'amber');
  }, [orders, settings.restaurantName, notify]);

  const handleRevokePairCode = useCallback(async () => {
    if (hostPairCode) {
      await revokeTvPairing(hostPairCode);
    }
    setHostPairCode('');
    saveHostPairCode('');
    notify('Disconnected paired TV code.');
  }, [hostPairCode, notify]);

  const showingDemoOrders = realLiveOrders.length === 0 && pairStatus !== 'connected' && demoEnabled;
  const liveOrders = showingDemoOrders ? demoOrders : realLiveOrders;

  // Cycle demo order queue gently every 11s when no real live orders are connected
  useEffect(() => {
    if (!showingDemoOrders) return;
    const id = window.setInterval(() => {
      setDemoOrders((prev) => {
        const copy = prev.map((o) => ({ ...o }));
        const prepIdx = copy.findIndex((o) => o.status === 'preparing');
        const newIdx = copy.findIndex((o) => o.status === 'new');
        const oldestReadyIdx = copy.findIndex((o) => o.status === 'ready');
        if (prepIdx >= 0) {
          copy[prepIdx].status = 'ready';
          copy[prepIdx].updatedAtMs = Date.now();
        }
        if (newIdx >= 0) {
          copy[newIdx].status = 'preparing';
          copy[newIdx].updatedAtMs = Date.now();
        }
        if (oldestReadyIdx >= 0 && copy.filter((o) => o.status === 'ready').length > 3) {
          const nextNum = Math.max(...copy.map((o) => o.orderNumber)) + 1;
          copy[oldestReadyIdx] = {
            id: `demo-${nextNum}`,
            orderNumber: nextNum,
            fulfillment: nextNum % 3 === 0 ? 'pickup' : nextNum % 3 === 1 ? 'dine_in' : 'delivery',
            tableNumber: nextNum % 3 === 1 ? ((nextNum % 8) + 1) : undefined,
            itemCount: (nextNum % 4) + 1,
            status: 'new',
            updatedAtMs: Date.now(),
          };
        }
        return copy;
      });
    }, 11000);
    return () => window.clearInterval(id);
  }, [showingDemoOrders]);

  const readyOrders = useMemo(() => liveOrders.filter((o) => o.status === 'ready'), [liveOrders]);
  const preparingOrders = useMemo(() => liveOrders.filter((o) => o.status === 'preparing'), [liveOrders]);
  const queuedOrders = useMemo(() => liveOrders.filter((o) => o.status === 'new'), [liveOrders]);

  const triggerReadyAnnouncement = useCallback(
    (ord?: DisplayOrderSummary) => {
      const target = ord || readyOrders[0] || {
        id: 'sample',
        orderNumber: 104,
        fulfillment: 'dine_in' as const,
        tableNumber: 4,
        itemCount: 2,
        status: 'ready' as const,
        updatedAtMs: Date.now(),
      };
      playKdsChime({ ...DEFAULT_KDS_CHIME_SETTINGS, volume: 0.7 }, { preset: 'double_ding', repeats: 2 });
      try {
        if ('speechSynthesis' in window) {
          const place = target.tableNumber ? `for table ${target.tableNumber}` : 'for pickup';
          const utter = new SpeechSynthesisUtterance(
            `Order number ${target.orderNumber} ${place} is ready.`
          );
          utter.lang = settings.voiceLang || 'en-US';
          utter.rate = 0.96;
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // Ignore speech errors on restricted devices
      }
      notify(`Announced Order #${target.orderNumber} ready.`);
    },
    [notify, readyOrders, settings.voiceLang]
  );

  // Announce newly READY orders via Web Audio chime + Speech Synthesis
  useEffect(() => {
    const currentReadyIds = new Set(readyOrders.map((o) => o.id));
    if (!initializedReadyRef.current) {
      prevReadyIdsRef.current = currentReadyIds;
      initializedReadyRef.current = true;
      return;
    }
    const newlyReady = readyOrders.filter((o) => !prevReadyIdsRef.current.has(o.id));
    prevReadyIdsRef.current = currentReadyIds;

    if (newlyReady.length > 0 && config.announceReadyVoice) {
      playKdsChime({ ...DEFAULT_KDS_CHIME_SETTINGS, volume: 0.7 }, { preset: 'double_ding', repeats: 2 });
      try {
        if ('speechSynthesis' in window) {
          const ord = newlyReady[0];
          const place = ord.tableNumber ? `for table ${ord.tableNumber}` : 'for pickup';
          const utter = new SpeechSynthesisUtterance(
            `Order number ${ord.orderNumber} ${place} is ready.`
          );
          utter.lang = settings.voiceLang || 'en-US';
          utter.rate = 0.96;
          window.speechSynthesis.speak(utter);
        }
      } catch {
        // Ignore speech errors on restricted devices
      }
    }
  }, [readyOrders, config.announceReadyVoice, settings.voiceLang]);

  // Generate QR Code pointing to chosen guest target
  useEffect(() => {
    const base = window.location.origin + window.location.pathname;
    const url =
      config.qrTarget === 'kiosk'
        ? `${base}?mode=kiosk`
        : config.qrTarget === 'table_4'
          ? `${base}?mode=table&t=4`
          : base;

    QRCode.toDataURL(url, {
      margin: 1,
      width: 240,
      color: { dark: '#064E3B', light: '#FFFFFF' },
    })
      .then((data) => setQrDataUrl(data))
      .catch(() => setQrDataUrl(''));
  }, [config.qrTarget]);

  // Build active video playlist
  const videoPlaylist: PlaylistEntry[] = useMemo(() => {
    const ytEntries: PlaylistEntry[] = config.youtubeItems
      .filter((y) => y.active && (y.videoId || y.playlistId))
      .map((item) => ({ source: 'youtube', item }));
    const offEntries: PlaylistEntry[] = config.offlineVideos
      .filter((v) => v.active)
      .map((item) => ({ source: 'offline', item }));

    if (config.videoSource === 'youtube') return ytEntries;
    if (config.videoSource === 'offline') return offEntries;
    return [...offEntries, ...ytEntries];
  }, [config.youtubeItems, config.offlineVideos, config.videoSource]);

  const safeVideoIdx = videoPlaylist.length > 0 ? videoIdx % videoPlaylist.length : 0;
  const currentVideo = videoPlaylist[safeVideoIdx] || null;

  // Load offline video blob into object URL when active
  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;

    setOfflineVideoError(false);
    if (!currentVideo || currentVideo.source !== 'offline') {
      setOfflineVideoUrl(null);
      return;
    }

    getOfflineMediaBlob(currentVideo.item.id)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setOfflineVideoError(true);
          setOfflineVideoUrl(null);
          return;
        }
        activeUrl = URL.createObjectURL(blob);
        setOfflineVideoUrl(activeUrl);
      })
      .catch(() => {
        if (!cancelled) setOfflineVideoError(true);
      });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [currentVideo?.source === 'offline' ? currentVideo.item.id : null]);

  useEffect(() => {
    if (videoElRef.current) {
      videoElRef.current.volume = config.videoVolume;
      videoElRef.current.muted = config.videoMuted;
    }
  }, [config.videoVolume, config.videoMuted, offlineVideoUrl]);

  // Build active offline audio playlist
  const activeAudioTracks = useMemo(
    () => config.offlineAudio.filter((a) => a.active),
    [config.offlineAudio]
  );
  const safeAudioIdx = activeAudioTracks.length > 0 ? audioIdx % activeAudioTracks.length : 0;
  const currentAudioTrack = activeAudioTracks[safeAudioIdx] || null;

  // Load offline audio blob
  useEffect(() => {
    let activeUrl: string | null = null;
    let cancelled = false;

    if (config.musicSource !== 'offline' || !currentAudioTrack) {
      setOfflineAudioUrl(null);
      return;
    }

    getOfflineMediaBlob(currentAudioTrack.id)
      .then((blob) => {
        if (cancelled || !blob) return;
        activeUrl = URL.createObjectURL(blob);
        setOfflineAudioUrl(activeUrl);
      })
      .catch(() => {
        if (!cancelled) setOfflineAudioUrl(null);
      });

    return () => {
      cancelled = true;
      if (activeUrl) URL.revokeObjectURL(activeUrl);
    };
  }, [config.musicSource, currentAudioTrack?.id]);

  // Sync playback engine (ambient synth vs offline MP3)
  useEffect(() => {
    if (!musicPlaying || config.musicSource === 'off') {
      ambientAudio.stop();
      if (audioElRef.current) audioElRef.current.pause();
      return;
    }

    if (config.musicSource === 'ambient') {
      if (audioElRef.current) audioElRef.current.pause();
      ambientAudio.start(config.ambientMood, config.musicVolume);
    } else if (config.musicSource === 'offline') {
      ambientAudio.stop();
      if (audioElRef.current && offlineAudioUrl) {
        audioElRef.current.volume = config.musicVolume;
        void audioElRef.current.play().catch(() => {});
      }
    }

    return () => {
      ambientAudio.stop();
    };
  }, [musicPlaying, config.musicSource, config.ambientMood, offlineAudioUrl]);

  useEffect(() => {
    ambientAudio.setVolume(config.musicVolume);
    if (audioElRef.current) audioElRef.current.volume = config.musicVolume;
  }, [config.musicVolume]);

  const handleNextAudio = useCallback(() => {
    if (activeAudioTracks.length === 0) return;
    if (config.musicShuffle && activeAudioTracks.length > 1) {
      let next = safeAudioIdx;
      while (next === safeAudioIdx) next = Math.floor(Math.random() * activeAudioTracks.length);
      setAudioIdx(next);
    } else {
      setAudioIdx((i) => (i + 1) % activeAudioTracks.length);
    }
  }, [activeAudioTracks.length, config.musicShuffle, safeAudioIdx]);

  const handlePrevAudio = useCallback(() => {
    if (activeAudioTracks.length === 0) return;
    setAudioIdx((i) => (i - 1 + activeAudioTracks.length) % activeAudioTracks.length);
  }, [activeAudioTracks.length]);

  // Combine custom Offer slides + live active Firestore coupons
  const allOfferSlides: PromoOfferSlide[] = useMemo(() => {
    const custom = config.offers.filter((o) => o.active);
    if (!config.autoIncludeCoupons) return custom;

    const activeCoupons = coupons.filter((c) => c.active);
    const couponSlides: PromoOfferSlide[] = activeCoupons.map((c, idx) => ({
      id: `coupon-slide-${c.id}`,
      title:
        c.discountType === 'percent'
          ? `${c.value}% Off Your Order`
          : `Save ${formatMoney(c.value)} Today`,
      titleNp: 'विशेष छुट अफर',
      subtitle:
        c.description ||
        `Valid on orders above ${formatMoney(c.minSubtotal)}. Apply at checkout or Kiosk.`,
      priceTag:
        c.discountType === 'percent' ? `${c.value}% OFF` : `${formatMoney(c.value)} OFF`,
      couponCode: c.code,
      imageUrl: menu[idx % Math.max(1, menu.length)]?.imageUrl || '/src/assets/images/hero_bistro_table_1797939145036.jpg',
      durationSec: config.offerRotationSec,
      active: true,
    }));

    return [...custom, ...couponSlides];
  }, [config.offers, config.autoIncludeCoupons, config.offerRotationSec, coupons, formatMoney, menu]);

  const safeOfferIdx = allOfferSlides.length > 0 ? offerIdx % allOfferSlides.length : 0;
  const activeOffer = allOfferSlides[safeOfferIdx] || null;

  useEffect(() => {
    if (allOfferSlides.length <= 1) return;
    const ms = Math.max(4, activeOffer?.durationSec || config.offerRotationSec) * 1000;
    const id = window.setTimeout(() => {
      setOfferIdx((i) => (i + 1) % allOfferSlides.length);
    }, ms);
    return () => window.clearTimeout(id);
  }, [allOfferSlides.length, safeOfferIdx, activeOffer?.durationSec, config.offerRotationSec]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      wakeControls();
      if (e.key === '1') updateConfig({ ...config, layout: 'split' });
      else if (e.key === '2') updateConfig({ ...config, layout: 'video' });
      else if (e.key === '3') updateConfig({ ...config, layout: 'orders' });
      else if (e.key === '4') updateConfig({ ...config, layout: 'offers' });
      else if (e.key.toLowerCase() === 'f') void toggleFullscreen();
      else if (e.key.toLowerCase() === 'k') onNavigate('kiosk');
      else if (e.key.toLowerCase() === 's') setStudioOpen((v) => !v);
      else if (e.key === ' ') {
        e.preventDefault();
        setMusicPlaying((p) => !p);
      } else if (e.key === 'ArrowRight' && videoPlaylist.length > 1) {
        setVideoIdx((i) => (i + 1) % videoPlaylist.length);
      } else if (e.key === 'ArrowLeft' && videoPlaylist.length > 1) {
        setVideoIdx((i) => (i - 1 + videoPlaylist.length) % videoPlaylist.length);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [config, onNavigate, toggleFullscreen, updateConfig, videoPlaylist.length, wakeControls]);

  const isDark = config.theme === 'dark_tv';
  const bsToday = adToBs(now.toISOString().slice(0, 10));
  const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const renderVideoSurface = (fullBleed = false) => {
    if (!currentVideo) {
      if (activeOffer) {
        return (
          <div className="relative w-full h-full bg-[#06120E] overflow-hidden">
            <img
              key={activeOffer.id}
              src={activeOffer.imageUrl}
              alt={activeOffer.title}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover transition-transform duration-[6000ms] ease-out scale-[1.03]"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/35 to-black/30" />

            <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-3">
              <div className="px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-sm text-white text-xs font-medium">
                {settings.restaurantName} · Showcase Reel
              </div>
              <button
                type="button"
                onClick={() => setStudioOpen(true)}
                className="px-3 py-1.5 rounded-lg bg-black/65 hover:bg-[#047857] text-white text-xs font-semibold backdrop-blur-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" />
                Add YouTube / MP4
              </button>
            </div>

            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-10 text-white flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-2xl space-y-2">
                {activeOffer.couponCode && (
                  <p className="font-mono text-xs sm:text-sm font-semibold text-[#6EE7B7] tracking-wide">
                    PROMO CODE · {activeOffer.couponCode}
                  </p>
                )}
                <h2 className={`font-display font-bold leading-tight text-balance ${fullBleed ? 'text-4xl sm:text-6xl' : 'text-3xl sm:text-5xl'}`}>
                  {activeOffer.title}
                </h2>
                {activeOffer.titleNp && (
                  <p className="text-lg sm:text-2xl text-white/90">{activeOffer.titleNp}</p>
                )}
                {activeOffer.subtitle && (
                  <p className="text-sm sm:text-base text-white/80 max-w-xl">{activeOffer.subtitle}</p>
                )}
                {allOfferSlides.length > 1 && (
                  <div className="flex items-center gap-2 pt-2">
                    <button
                      type="button"
                      aria-label="Previous slide"
                      onClick={() => setOfferIdx((i) => (i - 1 + allOfferSlides.length) % allOfferSlides.length)}
                      className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <div className="flex items-center gap-1.5">
                      {allOfferSlides.map((s, idx) => (
                        <button
                          key={s.id}
                          type="button"
                          aria-label={`Slide ${idx + 1}`}
                          onClick={() => setOfferIdx(idx)}
                          className={`h-1.5 rounded-full transition-all cursor-pointer ${
                            idx === safeOfferIdx ? 'w-7 bg-[#34D399]' : 'w-2 bg-white/40'
                          }`}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      aria-label="Next slide"
                      onClick={() => setOfferIdx((i) => (i + 1) % allOfferSlides.length)}
                      className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>

              {activeOffer.priceTag && (
                <div className="font-mono text-3xl sm:text-5xl font-bold text-[#34D399] tabular-nums">
                  {activeOffer.priceTag}
                </div>
              )}
            </div>
          </div>
        );
      }

      return (
        <div
          className={`relative w-full h-full flex flex-col items-center justify-center p-8 text-center ${
            isDark ? 'bg-[#101A16] text-[#E6ECE9]' : 'bg-[#EFF4F1] text-[#121A16]'
          }`}
        >
          <Film className="w-12 h-12 text-[#10B981] mb-3 opacity-80" />
          <h3 className="font-display text-xl font-bold">No Video Selected</h3>
          <p className="text-sm opacity-75 max-w-md mt-1">
            Open Display Studio to paste a YouTube video/playlist link or upload offline MP4/WebM promos.
          </p>
          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="mt-4 px-5 py-2.5 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer"
          >
            Open Display Studio
          </button>
        </div>
      );
    }

    if (currentVideo.source === 'youtube') {
      const embedUrl = buildYouTubeEmbedUrl(currentVideo.item, {
        muted: config.videoMuted,
        autoplay: true,
        loop: true,
      });
      return (
        <div className="relative w-full h-full bg-black overflow-hidden">
          {embedUrl ? (
            <iframe
              key={`${currentVideo.item.id}-${config.videoMuted}`}
              src={embedUrl}
              title={currentVideo.item.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="w-full h-full border-0"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white text-sm">
              Invalid YouTube embed link.
            </div>
          )}
          {!fullBleed && (
            <div className="pointer-events-none absolute top-3 left-3 px-3 py-1 rounded-md bg-black/65 backdrop-blur-sm text-white text-xs font-medium flex items-center gap-2">
              <Tv className="w-3.5 h-3.5 text-[#34D399]" />
              <span className="truncate max-w-[260px]">{currentVideo.item.title}</span>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="relative w-full h-full bg-black overflow-hidden">
        {offlineVideoUrl && !offlineVideoError ? (
          <video
            ref={videoElRef}
            key={currentVideo.item.id}
            src={offlineVideoUrl}
            autoPlay
            playsInline
            muted={config.videoMuted}
            loop={videoPlaylist.length === 1}
            onEnded={() => {
              if (videoPlaylist.length > 1) {
                setVideoIdx((i) => (i + 1) % videoPlaylist.length);
              }
            }}
            className="w-full h-full object-contain bg-black"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-white/80 text-sm p-6 text-center">
            <Film className="w-8 h-8 mb-2 text-[#10B981]" />
            <p>{offlineVideoError ? 'Offline video blob missing on this device.' : 'Loading offline video...'}</p>
          </div>
        )}
        {!fullBleed && (
          <div className="pointer-events-none absolute top-3 left-3 px-3 py-1 rounded-md bg-black/65 backdrop-blur-sm text-white text-xs font-medium">
            {currentVideo.item.title} · Offline
          </div>
        )}
      </div>
    );
  };

  const renderOfferCard = (expanded = false) => {
    if (!activeOffer) return null;
    return (
      <div
        className={`relative overflow-hidden rounded-xl border ${
          isDark ? 'border-white/10 bg-[#111B17]' : 'border-[#DCE3DF] bg-white'
        } ${expanded ? 'h-full min-h-[420px]' : 'h-48 shrink-0'}`}
      >
        <img
          src={activeOffer.imageUrl}
          alt={activeOffer.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/15" />
        <div className={`absolute inset-x-0 bottom-0 text-white ${expanded ? 'p-8 sm:p-12' : 'p-4'}`}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className={expanded ? 'max-w-2xl space-y-2' : 'space-y-0.5 min-w-0'}>
              {activeOffer.couponCode && (
                <p className={`font-mono font-semibold tracking-wide text-[#6EE7B7] ${expanded ? 'text-sm' : 'text-[11px]'}`}>
                  USE CODE {activeOffer.couponCode}
                </p>
              )}
              <h3 className={`font-display font-bold leading-tight text-balance ${expanded ? 'text-3xl sm:text-5xl' : 'text-base'}`}>
                {activeOffer.title}
              </h3>
              {activeOffer.titleNp && (
                <p className={`text-white/90 ${expanded ? 'text-lg sm:text-xl' : 'text-xs truncate'}`}>
                  {activeOffer.titleNp}
                </p>
              )}
              {expanded && activeOffer.subtitle && (
                <p className="text-sm sm:text-base text-white/80 max-w-xl pt-1">{activeOffer.subtitle}</p>
              )}
            </div>
            {activeOffer.priceTag && (
              <div className={`font-mono font-bold text-[#34D399] tabular-nums shrink-0 ${expanded ? 'text-3xl sm:text-4xl' : 'text-lg'}`}>
                {activeOffer.priceTag}
              </div>
            )}
          </div>
          {allOfferSlides.length > 1 && (
            <div className="flex items-center gap-1.5 mt-3">
              {allOfferSlides.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Show offer ${idx + 1}`}
                  onClick={() => setOfferIdx(idx)}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === safeOfferIdx ? 'w-6 bg-[#34D399]' : 'w-2 bg-white/40 hover:bg-white/70'
                  }`}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderOrderBoard = (fullPage = false) => {
    const surface = isDark ? 'bg-[#101915] border-white/10 text-white' : 'bg-white border-[#DCE3DF] text-[#121A16]';
    const muted = isDark ? 'text-white/60' : 'text-[#6D7D76]';

    return (
      <div className={`rounded-xl border p-4 sm:p-5 flex flex-col gap-4 ${surface} ${fullPage ? 'h-full' : 'flex-1 min-h-0 overflow-hidden'}`}>
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/10">
          <div>
            <h2 className={`font-display font-bold leading-tight ${fullPage ? 'text-2xl' : 'text-base'}`}>
              Live Order Status · अर्डर स्थिति
            </h2>
            <p className={`text-xs ${muted}`}>
              {pairStatus === 'connected'
                ? `Paired TV Live · Code ${activePairCode}`
                : showingDemoOrders
                  ? 'Demo queue cycling live · Pair a 6-digit code for real tokens'
                  : 'Ready tokens announce automatically · तयार भएपछि नम्बर बोलाइन्छ'}
            </p>
          </div>
          {!isStaffAuthorized && (
            <div className="flex flex-wrap items-center gap-1.5">
              {pairStatus === 'connected' ? (
                <button
                  type="button"
                  onClick={() => {
                    saveTvPairCode('');
                    setActivePairCode('');
                    setPairStatus('idle');
                  }}
                  className={`px-2.5 h-7 rounded-md border text-[11px] font-medium shrink-0 cursor-pointer ${
                    isDark ? 'border-white/20 text-white/80 hover:text-white' : 'border-[#DCE3DF] text-[#4B5B54]'
                  }`}
                >
                  Unpair
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = pairDraft.replace(/\D/g, '').slice(0, 6);
                    if (!isValidPairCode(clean)) {
                      notify('Enter a 6-digit TV pairing code from POS Studio.', 'amber');
                      return;
                    }
                    saveTvPairCode(clean);
                    setActivePairCode(clean);
                    setPairDraft('');
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={pairDraft}
                    onChange={(e) => setPairDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="6-digit code"
                    aria-label="6-digit TV pairing code"
                    className={`w-24 h-7 px-2 rounded-md border text-[11px] font-mono tabular-nums ${
                      isDark
                        ? 'bg-black/30 border-white/15 text-white placeholder:text-white/40'
                        : 'bg-[#F6F8F7] border-[#DCE3DF] text-[#121A16]'
                    }`}
                  />
                  <button
                    type="submit"
                    className="px-2.5 h-7 rounded-md bg-[#047857] text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Pair TV
                  </button>
                </form>
              )}
              {showingDemoOrders && (
                <button
                  type="button"
                  onClick={() => setDemoEnabled(false)}
                  className={`px-2 h-7 rounded-md border text-[11px] font-medium shrink-0 cursor-pointer ${
                    isDark ? 'border-white/15 text-white/70 hover:text-white' : 'border-[#DCE3DF] text-[#6D7D76]'
                  }`}
                >
                  Hide Demo
                </button>
              )}
            </div>
          )}
          {!isStaffAuthorized && realLiveOrders.length === 0 && !showingDemoOrders && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (trackInput.trim()) onNavigate('track');
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder="Order #"
                className={`w-24 h-8 px-2.5 rounded-md border text-xs font-mono ${
                  isDark
                    ? 'bg-black/30 border-white/15 text-white placeholder:text-white/40'
                    : 'bg-[#F6F8F7] border-[#DCE3DF] text-[#121A16]'
                }`}
              />
              <button
                type="submit"
                className="px-2.5 h-8 rounded-md bg-[#047857] text-white text-xs font-semibold cursor-pointer"
              >
                Track
              </button>
            </form>
          )}
        </div>

        <div className={`grid gap-4 flex-1 min-h-0 overflow-y-auto ${fullPage ? 'md:grid-cols-3' : 'grid-cols-1'}`}>
          {/* READY */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#10B981]">
              <span>READY FOR PICKUP · तयार भयो</span>
              <span className="font-mono tabular-nums">{readyOrders.length}</span>
            </div>
            {readyOrders.length === 0 ? (
              <p className={`text-xs py-3 ${muted}`}>No orders waiting at pass</p>
            ) : (
              <div className={`grid gap-2 ${fullPage ? 'grid-cols-2' : 'grid-cols-2'}`}>
                {readyOrders.slice(0, fullPage ? 12 : 6).map((ord) => (
                  <div
                    key={ord.id}
                    className={`rounded-lg px-3 py-3 border ${
                      isDark
                        ? 'bg-[#064E3B]/60 border-[#10B981]/50 text-[#ECFDF5]'
                        : 'bg-[#ECFDF5] border-[#047857] text-[#064E3B]'
                    }`}
                  >
                    <p className={`font-mono font-bold tabular-nums leading-none ${fullPage ? 'text-4xl' : 'text-2xl'}`}>
                      #{ord.orderNumber}
                    </p>
                    <p className="text-[11px] opacity-85 mt-1 capitalize truncate">
                      {ord.tableNumber ? `Table ${ord.tableNumber}` : ord.fulfillment.replace('_', ' ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* PREPARING */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-[#F59E0B]">
              <span>PREPARING · तयारी हुँदै</span>
              <span className="font-mono tabular-nums">{preparingOrders.length}</span>
            </div>
            {preparingOrders.length === 0 ? (
              <p className={`text-xs py-3 ${muted}`}>Kitchen queue clear</p>
            ) : (
              <div className={`grid gap-2 ${fullPage ? 'grid-cols-2' : 'grid-cols-3'}`}>
                {preparingOrders.slice(0, fullPage ? 12 : 6).map((ord) => (
                  <div
                    key={ord.id}
                    className={`rounded-lg px-3 py-2.5 border ${
                      isDark
                        ? 'bg-[#78350F]/30 border-[#F59E0B]/40 text-[#FEF3C7]'
                        : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                    }`}
                  >
                    <p className={`font-mono font-bold tabular-nums leading-none ${fullPage ? 'text-3xl' : 'text-xl'}`}>
                      #{ord.orderNumber}
                    </p>
                    <p className="text-[10px] opacity-80 mt-1 truncate">
                      {ord.tableNumber ? `T-${ord.tableNumber}` : `${ord.itemCount} items`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* QUEUED */}
          {(fullPage || queuedOrders.length > 0) && (
            <div className="space-y-2">
              <div className={`flex items-center justify-between text-xs font-semibold ${muted}`}>
                <span>RECEIVED · नयाँ अर्डर</span>
                <span className="font-mono tabular-nums">{queuedOrders.length}</span>
              </div>
              {queuedOrders.length === 0 ? (
                <p className={`text-xs py-3 ${muted}`}>No new tickets in queue</p>
              ) : (
                <div className={`grid gap-2 ${fullPage ? 'grid-cols-2' : 'grid-cols-3'}`}>
                  {queuedOrders.slice(0, fullPage ? 12 : 6).map((ord) => (
                    <div
                      key={ord.id}
                      className={`rounded-lg px-3 py-2 border ${
                        isDark ? 'bg-white/5 border-white/10 text-white/90' : 'bg-[#F6F8F7] border-[#DCE3DF] text-[#121A16]'
                      }`}
                    >
                      <p className={`font-mono font-semibold tabular-nums leading-none ${fullPage ? 'text-2xl' : 'text-lg'}`}>
                        #{ord.orderNumber}
                      </p>
                      <p className={`text-[10px] mt-1 ${muted}`}>
                        {ord.tableNumber ? `Table ${ord.tableNumber}` : 'Takeaway'}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {!isStaffAuthorized && liveOrders.length === 0 && (
          <p className={`text-[11px] pt-2 border-t border-current/10 ${muted}`}>
            Sign in as staff in another tab (or on this TV) to stream the full live kitchen order queue.
          </p>
        )}
      </div>
    );
  };

  return (
    <div
      ref={rootRef}
      onMouseMove={wakeControls}
      onTouchStart={wakeControls}
      className={`h-screen w-screen overflow-hidden flex flex-col select-none ${
        isDark ? 'bg-[#090F0C] text-[#F1F5F3]' : 'bg-[#F6F8F7] text-[#121A16]'
      }`}
    >
      {/* Hidden audio element for offline MP3/WAV playback */}
      {offlineAudioUrl && (
        <audio
          ref={audioElRef}
          src={offlineAudioUrl}
          loop={config.musicLoop && activeAudioTracks.length <= 1}
          onEnded={() => {
            if (activeAudioTracks.length > 1) handleNextAudio();
            else if (config.musicLoop && audioElRef.current) {
              audioElRef.current.currentTime = 0;
              void audioElRef.current.play().catch(() => {});
            } else {
              setMusicPlaying(false);
            }
          }}
        />
      )}

      {/* Slim TV Header */}
      <header
        className={`h-14 px-5 border-b flex items-center justify-between gap-4 shrink-0 ${
          isDark ? 'bg-[#0D1612] border-white/10' : 'bg-white border-[#DCE3DF]'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap truncate">
            {settings.restaurantName}
          </span>
          <span className={`hidden sm:inline text-xs ${isDark ? 'text-white/50' : 'text-[#6D7D76]'}`}>
            · Public Display &amp; Self-Order Kiosk
          </span>
        </div>

        {/* Center quick actions */}
        <div className="flex items-center gap-1.5">
          {config.showClock && (
            <div className={`hidden md:flex items-center gap-2 pr-3 mr-1 border-r text-xs font-mono tabular-nums ${isDark ? 'border-white/15 text-white/80' : 'border-[#DCE3DF] text-[#4B5B54]'}`}>
              <Clock className="w-3.5 h-3.5 text-[#10B981]" />
              <span>{timeStr}</span>
              <span className="opacity-50">/</span>
              <span>BS {bsToday.display}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => triggerReadyAnnouncement()}
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
              isDark ? 'border-white/15 text-white/90 hover:bg-white/10' : 'border-[#DCE3DF] text-[#121A16] hover:bg-[#F6F8F7]'
            }`}
          >
            <BellRing className="w-3.5 h-3.5 text-[#10B981]" />
            Test Ready Call
          </button>
          <button
            type="button"
            onClick={() => {
              if (config.musicSource === 'off') {
                updateConfig({ ...config, musicSource: 'ambient' });
                setMusicPlaying(true);
              } else {
                setMusicPlaying((p) => !p);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
              musicPlaying
                ? 'border-[#10B981] bg-[#047857]/20 text-[#34D399]'
                : isDark
                  ? 'border-white/15 text-white/90 hover:bg-white/10'
                  : 'border-[#DCE3DF] text-[#121A16] hover:bg-[#F6F8F7]'
            }`}
          >
            {musicPlaying ? <Pause className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
            {musicPlaying ? 'Pause Music' : 'Play Music'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('kiosk')}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] whitespace-nowrap cursor-pointer"
          >
            <TabletSmartphone className="w-3.5 h-3.5" />
            Order Kiosk
          </button>
        </div>
      </header>

      {/* Main Content Stage */}
      <main className="flex-1 min-h-0 p-3 sm:p-4 relative overflow-hidden">
        {config.layout === 'split' && (
          <div className="h-full grid lg:grid-cols-12 gap-4 min-h-0">
            <div className="lg:col-span-8 min-h-[260px] rounded-xl overflow-hidden border border-white/10 relative">
              {renderVideoSurface(false)}
              {videoPlaylist.length > 1 && controlsVisible && (
                <div className="absolute bottom-3 right-3 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous video"
                    onClick={() => setVideoIdx((i) => (i - 1 + videoPlaylist.length) % videoPlaylist.length)}
                    className="w-9 h-9 rounded-lg bg-black/70 text-white hover:bg-black flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next video"
                    onClick={() => setVideoIdx((i) => (i + 1) % videoPlaylist.length)}
                    className="w-9 h-9 rounded-lg bg-black/70 text-white hover:bg-black flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>

            <div className="lg:col-span-4 flex flex-col gap-3 min-h-0">
              {renderOrderBoard(false)}
              {renderOfferCard(false)}
              {config.showQrCard && qrDataUrl && (
                <div
                  className={`shrink-0 rounded-xl border p-3 flex items-center gap-3 ${
                    isDark ? 'bg-[#101915] border-white/10' : 'bg-white border-[#DCE3DF]'
                  }`}
                >
                  <img
                    src={qrDataUrl}
                    alt="Scan to order QR code"
                    className="w-16 h-16 rounded-lg bg-white p-1 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold flex items-center gap-1.5">
                      <QrCode className="w-3.5 h-3.5 text-[#10B981]" />
                      Scan to Order · मोबाइलबाट अर्डर
                    </p>
                    <p className={`text-[11px] mt-0.5 leading-snug ${isDark ? 'text-white/60' : 'text-[#6D7D76]'}`}>
                      {config.qrTarget === 'kiosk'
                        ? 'Open self-order kiosk on your phone'
                        : config.qrTarget === 'table_4'
                          ? 'Quick table QR ordering menu'
                          : 'Browse full live menu & pay via Fonepay/eSewa'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {config.layout === 'video' && (
          <div className="h-full rounded-xl overflow-hidden border border-white/10 relative">
            {renderVideoSurface(true)}
            {videoPlaylist.length > 1 && controlsVisible && (
              <div className="absolute bottom-20 right-5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setVideoIdx((i) => (i - 1 + videoPlaylist.length) % videoPlaylist.length)}
                  className="px-3 py-2 rounded-lg bg-black/70 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setVideoIdx((i) => (i + 1) % videoPlaylist.length)}
                  className="px-3 py-2 rounded-lg bg-black/70 text-white text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        )}

        {config.layout === 'orders' && <div className="h-full">{renderOrderBoard(true)}</div>}

        {config.layout === 'offers' && (
          <div className="h-full grid lg:grid-cols-12 gap-4 min-h-0">
            <div className="lg:col-span-8 min-h-0">{renderOfferCard(true)}</div>
            <div className={`lg:col-span-4 rounded-xl border p-5 flex flex-col min-h-0 ${isDark ? 'bg-[#101915] border-white/10' : 'bg-white border-[#DCE3DF]'}`}>
              <h3 className="font-display text-lg font-bold flex items-center gap-2 pb-3 border-b border-current/10">
                <UtensilsCrossed className="w-4 h-4 text-[#10B981]" />
                Featured Menu · आजको मेनु
              </h3>
              <div className="flex-1 overflow-y-auto divide-y divide-current/10 mt-1">
                {menu.filter((m) => m.available).slice(0, 10).map((item) => (
                  <div key={item.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-11 h-11 rounded-lg object-cover bg-black/20 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{item.name}</p>
                        {item.nameNp && (
                          <p className={`text-[11px] truncate ${isDark ? 'text-white/60' : 'text-[#6D7D76]'}`}>
                            {item.nameNp}
                          </p>
                        )}
                      </div>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#10B981] tabular-nums shrink-0">
                      {formatMoney(item.price)}
                    </span>
                  </div>
                ))}
              </div>
              {config.showQrCard && qrDataUrl && (
                <div className="pt-3 mt-2 border-t border-current/10 flex items-center gap-3">
                  <img src={qrDataUrl} alt="Scan to order" className="w-14 h-14 rounded-lg bg-white p-1 shrink-0" />
                  <p className={`text-xs ${isDark ? 'text-white/75' : 'text-[#4B5B54]'}`}>
                    Scan QR or press <strong>Order Kiosk</strong> to place your order now.
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Auto-Hide TV Remote Control Bar */}
        <div
          className={`absolute bottom-4 left-1/2 -translate-x-1/2 z-30 transition-opacity duration-200 ${
            controlsVisible || studioOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
          }`}
        >
          <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#0D1612]/92 border border-white/15 text-white backdrop-blur-md shadow-xl flex-wrap justify-center max-w-[96vw]">
            <button
              type="button"
              onClick={() => onNavigate('storefront')}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Exit
            </button>

            <span className="h-5 w-px bg-white/15 mx-0.5" />

            {(
              [
                { id: 'split', label: 'Split TV' },
                { id: 'video', label: 'Video' },
                { id: 'orders', label: 'Orders' },
                { id: 'offers', label: 'Offers' },
              ] as Array<{ id: DisplayLayoutMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => updateConfig({ ...config, layout: m.id })}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  config.layout === m.id ? 'bg-[#047857] text-white' : 'text-white/80 hover:bg-white/10'
                }`}
              >
                {m.label}
              </button>
            ))}

            <span className="h-5 w-px bg-white/15 mx-0.5" />

            {/* Music Transport */}
            <div className="flex items-center gap-1">
              {config.musicSource === 'offline' && activeAudioTracks.length > 1 && (
                <button
                  type="button"
                  aria-label="Previous track"
                  onClick={handlePrevAudio}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (config.musicSource === 'off') {
                    updateConfig({ ...config, musicSource: 'ambient' });
                    setMusicPlaying(true);
                  } else {
                    setMusicPlaying((p) => !p);
                  }
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer ${
                  musicPlaying ? 'bg-white/15 text-[#6EE7B7]' : 'hover:bg-white/10 text-white/85'
                }`}
              >
                {musicPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <Music className="w-3.5 h-3.5" />
                <span className="hidden sm:inline max-w-[110px] truncate">
                  {config.musicSource === 'offline'
                    ? currentAudioTrack?.title || 'No MP3'
                    : config.musicSource === 'ambient'
                      ? config.ambientMood
                      : 'Music Off'}
                </span>
              </button>
              {config.musicSource === 'offline' && activeAudioTracks.length > 1 && (
                <button
                  type="button"
                  aria-label="Next track"
                  onClick={handleNextAudio}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label={config.videoMuted ? 'Unmute video' : 'Mute video'}
                onClick={() => updateConfig({ ...config, videoMuted: !config.videoMuted })}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                {config.videoMuted ? <VolumeX className="w-3.5 h-3.5 text-[#F59E0B]" /> : <Volume2 className="w-3.5 h-3.5 text-[#34D399]" />}
              </button>
            </div>

            <span className="h-5 w-px bg-white/15 mx-0.5" />

            <button
              type="button"
              onClick={() => setStudioOpen(true)}
              className="px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-xs font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              Studio
            </button>

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label="Toggle fullscreen"
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </main>

      {/* Scrolling Bottom Announcement Ticker */}
      {config.showTicker && config.tickerText.trim() && (
        <footer
          className={`h-9 border-t flex items-center overflow-hidden shrink-0 ${
            isDark ? 'bg-[#064E3B] border-white/10 text-[#ECFDF5]' : 'bg-[#064E3B] border-[#047857] text-white'
          }`}
        >
          <div className="px-3 h-full bg-[#047857] text-white text-[11px] font-semibold flex items-center gap-1.5 shrink-0 z-10">
            <Tag className="w-3 h-3" />
            <span>OFFERS</span>
          </div>
          <div className="flex-1 overflow-hidden">
            <div className="display-ticker-track text-xs font-medium tracking-wide">
              <span className="pr-16">{config.tickerText}</span>
              <span className="pr-16" aria-hidden="true">
                {config.tickerText}
              </span>
            </div>
          </div>
        </footer>
      )}

      {/* Manager Studio Slide-Over Drawer */}
      {studioOpen && (
        <DisplayStudioDrawer
          config={config}
          onUpdate={updateConfig}
          onClose={() => setStudioOpen(false)}
          onJumpVideo={(source, id) => {
            const idx = videoPlaylist.findIndex((p) => p.source === source && p.item.id === id);
            if (idx >= 0) setVideoIdx(idx);
            else {
              updateConfig({ ...config, videoSource: 'mixed' });
              setVideoIdx(0);
            }
            setStudioOpen(false);
          }}
          onJumpAudio={(id) => {
            const idx = activeAudioTracks.findIndex((t) => t.id === id);
            if (idx >= 0) {
              setAudioIdx(idx);
              updateConfig({ ...config, musicSource: 'offline' });
              setMusicPlaying(true);
            }
          }}
          onOpenKiosk={() => onNavigate('kiosk')}
          isStaffAuthorized={isStaffAuthorized}
          hostPairCode={hostPairCode}
          onGeneratePairCode={() => void handleGeneratePairCode()}
          onRevokePairCode={() => void handleRevokePairCode()}
          notify={notify}
        />
      )}
    </div>
  );
}
