import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  Play,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import {
  requestBrowserNotificationPermission,
  voiceEngine,
} from '../utils/voiceEngine';

export function StaffAlertsView() {
  const {
    alerts,
    inventory,
    voiceLogs,
    voiceEnabled,
    voiceRate,
    voiceURI,
    browserAlertsEnabled,
    toggleVoice,
    setVoiceRate,
    setVoiceURI,
    speakTest,
    setBrowserAlertsEnabled,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    deleteAlert,
    notify,
  } = useRestaurant();

  const [filter, setFilter] = useState<'all' | 'unread' | 'calls' | 'ready'>('all');
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    const load = () => setVoices(voiceEngine.getEnglishVoices());
    load();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = load;
    }
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  const lowStockItems = useMemo(
    () => inventory.filter((i) => i.onHand <= i.reorderLevel),
    [inventory]
  );

  const filteredAlerts = useMemo(() => {
    return alerts.filter((a) => {
      if (filter === 'unread') return !a.read;
      if (filter === 'calls') return a.type === 'waiter_call' || a.type === 'bill_request';
      if (filter === 'ready') return a.type === 'order_ready';
      return true;
    });
  }, [alerts, filter]);

  const unreadCount = alerts.filter((a) => !a.read).length;

  const handleEnableBrowserAlerts = async () => {
    if (browserAlertsEnabled) {
      setBrowserAlertsEnabled(false);
      notify('Browser push popups paused.');
      return;
    }
    const perm = await requestBrowserNotificationPermission();
    if (perm === 'granted') {
      setBrowserAlertsEnabled(true);
      notify('Mobile / desktop notifications enabled.');
    } else if (perm === 'unsupported') {
      notify('This browser does not support Notification popups.', 'amber');
    } else {
      notify('Notification permission denied in browser settings.', 'amber');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            Voice Alerts &amp; Staff Notifications
          </h2>
          <p className="text-sm text-[#4B5B54]">
            English Web Speech announcements and live mobile-friendly staff inbox for orders, table calls, and low stock.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={() => void acknowledgeAllAlerts()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#DCE3DF] bg-white text-sm font-medium text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4 text-[#047857]" />
            Mark All Read ({unreadCount})
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Staff Notification Feed */}
        <div className="lg:col-span-7 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['all', 'All'],
                  ['unread', `Unread (${unreadCount})`],
                  ['ready', 'Ready'],
                  ['calls', 'Table Calls'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    filter === key
                      ? 'bg-[#047857] text-white'
                      : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              onClick={() => void handleEnableBrowserAlerts()}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                browserAlertsEnabled
                  ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                  : 'bg-white border-[#DCE3DF] text-[#121A16]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              {browserAlertsEnabled ? 'Push Popups On' : 'Enable Push Popups'}
            </button>
          </div>

          {/* Low Inventory Banner Alerts */}
          {lowStockItems.length > 0 && (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 space-y-1.5">
              <p className="text-xs font-semibold text-[#B45309]">
                Low Inventory Warnings ({lowStockItems.length} ingredients below reorder level)
              </p>
              <div className="text-xs text-[#92400E] flex flex-wrap gap-x-4 gap-y-1 font-mono tabular-nums">
                {lowStockItems.map((i) => (
                  <span key={i.id}>
                    {i.ingredient}: {i.onHand}/{i.reorderLevel} {i.unit}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Feed List */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
            {filteredAlerts.length === 0 ? (
              <div className="p-10 text-center">
                <Bell className="w-7 h-7 text-[#6D7D76] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#121A16]">No notifications right now</p>
                <p className="text-xs text-[#6D7D76] mt-1">
                  New orders, ready plates, and Table QR calls appear here in real time.
                </p>
              </div>
            ) : (
              filteredAlerts.map((alert) => (
                <div
                  key={alert.id}
                  className={`p-4 flex items-start justify-between gap-3 ${
                    alert.read ? 'bg-white opacity-75' : 'bg-[#ECFDF5]/40'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs mb-1">
                      <span
                        className={`font-semibold capitalize ${
                          alert.type === 'waiter_call' || alert.type === 'bill_request'
                            ? 'text-[#B45309]'
                            : alert.type === 'order_ready' || alert.type === 'reservation'
                              ? 'text-[#047857]'
                              : 'text-[#121A16]'
                        }`}
                      >
                        {alert.type.replace('_', ' ')}
                      </span>
                      <span className="text-[#6D7D76]">·</span>
                      <span className="font-mono text-[#6D7D76] tabular-nums">
                        {alert.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {alert.acknowledgedBy && (
                        <>
                          <span className="text-[#6D7D76]">·</span>
                          <span className="text-[#047857]">Ack by {alert.acknowledgedBy}</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-[#121A16]">{alert.message}</p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => speakTest(alert.message)}
                      title="Replay spoken alert"
                      className="w-9 h-9 rounded-lg border border-[#DCE3DF] bg-white flex items-center justify-center text-[#4B5B54] hover:text-[#047857] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                    </button>
                    {!alert.read && (
                      <button
                        onClick={() => void acknowledgeAlert(alert)}
                        title="Acknowledge"
                        className="w-9 h-9 rounded-lg bg-[#047857] text-white flex items-center justify-center hover:bg-[#065F46] cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      onClick={() => void deleteAlert(alert.id)}
                      title="Dismiss"
                      className="w-9 h-9 rounded-lg border border-[#DCE3DF] bg-white flex items-center justify-center text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Right: Voice Announcements Console */}
        <div className="lg:col-span-5 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-5">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#DCE3DF]">
            <div>
              <h3 className="font-display font-bold text-[#121A16]">
                Voice Announcements
              </h3>
              <p className="text-xs text-[#6D7D76]">English Web Speech Queue</p>
            </div>
            <button
              onClick={() => toggleVoice(!voiceEnabled)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                voiceEnabled
                  ? 'bg-[#047857] text-white'
                  : 'bg-[#EFF4F1] text-[#121A16] border border-[#DCE3DF]'
              }`}
            >
              {voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              {voiceEnabled ? 'Voice Active' : 'Enable Voice'}
            </button>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">English Voice</label>
              <select
                value={voiceURI}
                onChange={(e) => setVoiceURI(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs"
              >
                <option value="">System Default (English)</option>
                {voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex justify-between font-medium text-[#4B5B54] mb-1">
                <span>Speech Rate</span>
                <span className="font-mono tabular-nums">{voiceRate.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.3}
                step={0.05}
                value={voiceRate}
                onChange={(e) => setVoiceRate(Number(e.target.value))}
                className="w-full accent-[#047857]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => speakTest('New dine-in order 105 for Table 4: two avocado tartines.')}
                className="py-2 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-medium text-[#121A16] hover:bg-[#ECFDF5] hover:border-[#047857] cursor-pointer"
              >
                Test New Order
              </button>
              <button
                onClick={() => speakTest('Order 105 for Table 4 is ready at the kitchen pass.')}
                className="py-2 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-medium text-[#121A16] hover:bg-[#ECFDF5] hover:border-[#047857] cursor-pointer"
              >
                Test Order Ready
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#DCE3DF]">
            <p className="text-xs font-medium text-[#4B5B54] mb-2">Recent Spoken Log</p>
            {voiceLogs.length === 0 ? (
              <p className="text-xs text-[#6D7D76]">No announcements played yet.</p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {voiceLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2.5 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] flex items-start justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="text-[#121A16]">{log.text}</p>
                      <p className="font-mono text-[10px] text-[#6D7D76] mt-0.5 tabular-nums">
                        {log.timestamp.toLocaleTimeString()} · {log.kind.replace('_', ' ')}
                      </p>
                    </div>
                    <button
                      onClick={() => speakTest(log.text)}
                      aria-label="Replay announcement"
                      className="p-1 text-[#047857] hover:bg-[#ECFDF5] rounded shrink-0 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
