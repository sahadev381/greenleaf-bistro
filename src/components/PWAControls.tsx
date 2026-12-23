import { useEffect, useState } from 'react';
import { CloudOff, Download, RefreshCw, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { t } from '../utils/i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return { isInstallable: !!deferredPrompt, isInstalled, isIOS, install };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  useEffect(() => {
    const on = () => setIsOnline(true);
    const off = () => setIsOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return isOnline;
}

export function PWAInstallButton() {
  const { settings } = useRestaurant();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const lang = settings.uiLang || 'en';

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={() => void install()}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-medium hover:bg-[#065F46] whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{t('install_app', lang)}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#4B5B54] hover:text-[#121A16] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#047857]" />
          <span>Install</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-[#121A16]/45 p-4">
            <div className="w-full max-w-sm rounded-xl bg-white border border-[#DCE3DF] p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-[#121A16]">Install on iPhone / iPad</h3>
                <button onClick={() => setShowIOSGuide(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
              </div>
              <p className="text-[#4B5B54] leading-relaxed">
                1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
                2. Scroll down and select <strong>Add to Home Screen</strong>.
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-lg bg-[#047857] text-white font-semibold cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineSyncBanner() {
  const isOnline = useOnlineStatus();
  const { settings, offlineQueueCount, flushOfflineQueue } = useRestaurant();
  const lang = settings.uiLang || 'en';

  if (isOnline && offlineQueueCount === 0) return null;

  return (
    <div
      className={`px-4 py-2 text-xs font-medium flex flex-wrap items-center justify-between gap-2 border-b print:hidden ${
        !isOnline
          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
          : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
      }`}
    >
      <div className="inline-flex items-center gap-2">
        <CloudOff className="w-3.5 h-3.5 shrink-0" />
        <span>
          {!isOnline
            ? `${t('offline_banner', lang)}${offlineQueueCount > 0 ? ` (${offlineQueueCount} queued)` : ''}`
            : `${offlineQueueCount} offline order${offlineQueueCount === 1 ? '' : 's'} ready to sync to Firestore.`}
        </span>
      </div>
      {isOnline && offlineQueueCount > 0 && (
        <button
          onClick={() => void flushOfflineQueue()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#047857] text-white text-[11px] font-semibold hover:bg-[#065F46] cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          Sync Now
        </button>
      )}
    </div>
  );
}
