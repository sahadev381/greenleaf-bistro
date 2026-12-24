import { useEffect, useState } from 'react';
import {
  detectApi,
  getApiToken,
  isApiEnabled,
  subscribeServerChanges,
  syncServerOrders,
} from './client';

/**
 * Keeps local UI views in sync with the server when the API is available.
 * Falls back to polling if SSE disconnects; completely inert in offline-only mode.
 */
export function ServerSyncBridge() {
  const [serverOnline, setServerOnline] = useState<boolean>(() => isApiEnabled());

  useEffect(() => {
    let mounted = true;
    let unsubEvents: (() => void) | undefined;

    const connect = () => {
      if (!mounted) return;
      const online = isApiEnabled() && Boolean(getApiToken());
      setServerOnline(isApiEnabled());
      unsubEvents?.();
      unsubEvents = undefined;
      if (online) {
        void syncServerOrders().catch(() => undefined);
        unsubEvents = subscribeServerChanges(() => setServerOnline(true));
      }
    };

    void detectApi().then(connect);
    const interval = setInterval(() => {
      void detectApi().then((ok) => {
        if (ok !== isApiEnabled() || (ok && getApiToken() && !unsubEvents)) connect();
        else setServerOnline(ok);
      });
    }, 15_000);
    const storageListener = () => connect();
    window.addEventListener('storage', storageListener);

    return () => {
      mounted = false;
      clearInterval(interval);
      unsubEvents?.();
      window.removeEventListener('storage', storageListener);
    };
  }, []);

  return (
    <span
      title={serverOnline ? 'Connected to Greenleaf API (multi-terminal sync)' : 'Offline — local browser storage'}
      className={`hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap ${
        serverOnline
          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${serverOnline ? 'bg-[#047857]' : 'bg-[#D97706]'}`} />
      {serverOnline ? 'Server Sync' : 'Offline Mode'}
    </span>
  );
}
