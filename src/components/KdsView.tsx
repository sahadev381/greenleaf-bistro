import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BedDouble,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Flame,
  MessageCircle,
  Printer,
  SlidersHorizontal,
  Utensils,
  Volume2,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { useHotel } from '../context/HotelContext';
import { computeMealPlanForecast } from '../utils/hotel';
import { adToBs } from '../utils/nepal';
import { t, type UiLang } from '../utils/i18n';
import { buildWhatsAppReadyUrl } from '../utils/whatsapp';
import {
  loadKdsChimeSettings,
  playKdsChime,
  saveKdsChimeSettings,
  unlockKdsAudio,
  type KdsChimeSettings,
} from '../utils/kdsChime';
import { voiceEngine } from '../utils/voiceEngine';
import { KITCHEN_STATIONS, type OrderRecord, type OrderStatus } from '../types';
import { StaffPinSwitcher } from './StaffPinSwitcher';
import { KdsAudioSettingsPanel } from './KdsAudioSettingsPanel';

function formatElapsed(createdAt: Date, nowMs: number): { label: string; minutes: number } {
  const diffSec = Math.max(0, Math.floor((nowMs - createdAt.getTime()) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return {
    label: `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    minutes: mins,
  };
}

export function KdsView() {
  const { menu, orders, settings, advanceOrderStatus, speakTest, notify } = useRestaurant();
  const { activeCheckedInReservations, kpis } = useHotel();
  const mealForecast = useMemo(
    () => computeMealPlanForecast(activeCheckedInReservations),
    [activeCheckedInReservations]
  );
  const [stationFilter, setStationFilter] = useState<string>('All');
  const [showCompleted, setShowCompleted] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [slipOrder, setSlipOrder] = useState<{ order: OrderRecord; kind: 'KOT' | 'BOT' } | null>(null);
  const [chimeSettings, setChimeSettings] = useState<KdsChimeSettings>(() => loadKdsChimeSettings());
  const [chimeOpen, setChimeOpen] = useState(false);
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(() => new Set());
  const [recentAlert, setRecentAlert] = useState<{
    orderNumber: number;
    kind: 'table_qr' | 'takeaway' | 'standard';
    label: string;
    isBarOnly: boolean;
  } | null>(null);
  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const overdueAlertedRef = useRef<Set<string>>(new Set());

  const updateChimeSettings = (patch: Partial<KdsChimeSettings>) => {
    setChimeSettings((prev) => {
      const next = { ...prev, ...patch };
      saveKdsChimeSettings(next);
      voiceEngine.setVolume(next.voiceVolume);
      return next;
    });
  };

  // Keep shared voiceEngine volume aligned with KDS voice volume slider
  useEffect(() => {
    voiceEngine.setVolume(chimeSettings.voiceVolume);
  }, [chimeSettings.voiceVolume]);

  // Unlock browser AudioContext automatically on the first user interaction inside KDS
  useEffect(() => {
    const unlock = () => unlockKdsAudio();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  // Automatically chime with distinct tones on incoming Table QR, Takeaway, or standard KDS orders
  useEffect(() => {
    const currentNew = orders.filter((o) => o.status === 'new');
    if (seenOrderIdsRef.current === null) {
      seenOrderIdsRef.current = new Set(currentNew.map((o) => o.id));
      return;
    }
    const arrived = currentNew.filter((o) => {
      if (seenOrderIdsRef.current!.has(o.id)) return false;
      if (stationFilter !== 'All' && !o.items.some((i) => i.station === stationFilter)) return false;
      return true;
    });
    currentNew.forEach((o) => seenOrderIdsRef.current!.add(o.id));
    if (arrived.length === 0) return;

    const classifyOrder = (o: OrderRecord): 'table_qr' | 'takeaway' | 'standard' => {
      if (o.source === 'table_qr') return 'table_qr';
      if (o.fulfillment === 'pickup') return 'takeaway';
      return 'standard';
    };

    const primaryOrder =
      arrived.find((o) => o.source === 'table_qr') ||
      arrived.find((o) => o.fulfillment === 'pickup') ||
      arrived[0];
    const orderKind = classifyOrder(primaryOrder);
    const hasOnlyBar = arrived.every((o) => o.items.every((i) => i.station === 'Espresso Bar'));

    const shouldChime =
      chimeSettings.enabled &&
      (orderKind === 'table_qr'
        ? chimeSettings.alertTableQr
        : orderKind === 'takeaway'
          ? chimeSettings.alertTakeaway
          : true);

    if (shouldChime) {
      playKdsChime(chimeSettings, { orderKind, isBarOrder: hasOnlyBar });
    }

    const label =
      orderKind === 'table_qr'
        ? `Table QR${primaryOrder.tableNumber ? ` · Table ${primaryOrder.tableNumber}` : ''}`
        : orderKind === 'takeaway'
          ? 'Takeaway / Pickup'
          : primaryOrder.tableNumber
            ? `Table ${primaryOrder.tableNumber}`
            : primaryOrder.fulfillment;

    setRecentAlert({
      orderNumber: primaryOrder.orderNumber,
      kind: orderKind,
      label,
      isBarOnly: hasOnlyBar,
    });

    setHighlightedIds((prev) => {
      const next = new Set(prev);
      arrived.forEach((o) => next.add(o.id));
      return next;
    });
    const timer = setTimeout(() => {
      setHighlightedIds((prev) => {
        const next = new Set(prev);
        arrived.forEach((o) => next.delete(o.id));
        return next;
      });
      setRecentAlert(null);
    }, 8000);
    return () => clearTimeout(timer);
  }, [orders, stationFilter, chimeSettings]);

  // Play an urgent chime once when an active ticket crosses 14 minutes
  useEffect(() => {
    if (!chimeSettings.enabled || !chimeSettings.overdueAlert) return;
    const overdueNew = orders.filter((o) => {
      if (o.status === 'ready' || o.status === 'served' || o.status === 'cancelled') return false;
      if (overdueAlertedRef.current.has(o.id)) return false;
      if (stationFilter !== 'All' && !o.items.some((i) => i.station === stationFilter)) return false;
      const mins = Math.floor((nowMs - o.createdAt.getTime()) / 60000);
      return mins >= 14;
    });
    if (overdueNew.length === 0) return;
    overdueNew.forEach((o) => overdueAlertedRef.current.add(o.id));
    playKdsChime(chimeSettings, { isOverdue: true, repeats: 1 });
  }, [nowMs, orders, stationFilter, chimeSettings]);

  const tickets = useMemo(() => {
    return orders
      .filter((o) => {
        if (!showCompleted && (o.status === 'served' || o.status === 'cancelled')) return false;
        if (stationFilter === 'All') return true;
        return o.items.some((i) => i.station === stationFilter);
      })
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }, [orders, stationFilter, showCompleted]);

  const counts = useMemo(() => {
    const active = orders.filter((o) => o.status !== 'served' && o.status !== 'cancelled');
    return {
      new: active.filter((o) => o.status === 'new').length,
      preparing: active.filter((o) => o.status === 'preparing').length,
      ready: active.filter((o) => o.status === 'ready').length,
    };
  }, [orders]);

  const uiLang: UiLang = settings.uiLang === 'ne' ? 'ne' : 'en';

  const renderNextAction = (order: OrderRecord) => {
    const map: Record<OrderStatus, { next: OrderStatus; label: string; cls: string } | null> = {
      new: { next: 'preparing', label: t('start_prep', uiLang), cls: 'bg-[#047857] text-white hover:bg-[#065F46]' },
      preparing: { next: 'ready', label: t('mark_ready', uiLang), cls: 'bg-[#B45309] text-white hover:bg-[#92400E]' },
      ready: { next: 'served', label: t('served', uiLang), cls: 'bg-[#121A16] text-white hover:bg-[#2A3832]' },
      served: null,
      cancelled: null,
    };
    const cfg = map[order.status];
    if (!cfg) return null;
    return (
      <button
        onClick={() => void advanceOrderStatus(order, cfg.next)}
        className={`w-full min-h-[44px] rounded-lg text-sm font-semibold transition-colors cursor-pointer ${cfg.cls}`}
      >
        {cfg.label}
      </button>
    );
  };

  const announceTicket = (order: OrderRecord) => {
    if (!chimeSettings.voiceAlertsEnabled) {
      notify('Voice alerts are muted in Audio Alerts settings.', 'amber');
      return;
    }
    voiceEngine.setVolume(chimeSettings.voiceVolume);
    if (settings.voiceLang === 'ne-NP') {
      const target = order.tableNumber ? `टेबल ${order.tableNumber}` : 'टेकअवे';
      speakTest(`अर्डर नम्बर ${order.orderNumber}, ${target} तयार भयो।`);
    } else {
      speakTest(
        `Order ${order.orderNumber} ${order.tableNumber ? `for Table ${order.tableNumber}` : ''} is ${order.status}.`
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Kitchen Display (KDS)</h2>
          <p className="text-sm text-[#4B5B54]">
            Live KOT/BOT queue with Bikram Sambat timestamps, delivery channels, 80mm thermal slip printing, and {settings.voiceLang === 'ne-NP' ? 'Nepali' : 'English'} voice alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <StaffPinSwitcher
            contextLabel="KDS"
            onSwitch={(op) => notify(`Switched active KDS operator to ${op.name}`)}
          />
          <div className="flex items-center gap-4 text-sm font-mono tabular-nums bg-white border border-[#DCE3DF] rounded-lg px-4 py-2">
            <span className="text-[#121A16]">New: <strong>{counts.new}</strong></span>
            <span className="text-[#B45309]">Prep: <strong>{counts.preparing}</strong></span>
            <span className="text-[#047857]">Ready: <strong>{counts.ready}</strong></span>
          </div>

          <button
            onClick={() => {
              const nextEnabled = !chimeSettings.enabled;
              updateChimeSettings({ enabled: nextEnabled });
              if (nextEnabled) {
                unlockKdsAudio();
                playKdsChime({ ...chimeSettings, enabled: true }, { repeats: 1 });
              }
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
              chimeSettings.enabled
                ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                : 'bg-white border-[#DCE3DF] text-[#6D7D76]'
            }`}
            title="Toggle KDS incoming order chime"
          >
            {chimeSettings.enabled ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
            {chimeSettings.enabled ? 'Chime On' : 'Chime Off'}
          </button>

          <button
            onClick={() => {
              unlockKdsAudio();
              setChimeOpen((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold cursor-pointer ${
              chimeOpen
                ? 'bg-[#121A16] border-[#121A16] text-white'
                : 'bg-white border-[#DCE3DF] text-[#121A16] hover:bg-[#EFF4F1]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Audio Alerts
          </button>
        </div>
      </div>

      {chimeOpen && (
        <KdsAudioSettingsPanel
          settings={chimeSettings}
          voiceLang={settings.voiceLang || 'en-US'}
          onUpdate={updateChimeSettings}
          onClose={() => setChimeOpen(false)}
          onTestVoice={(sample) => speakTest(sample)}
          notify={notify}
        />
      )}

      {recentAlert && (
        <div
          className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
            recentAlert.kind === 'table_qr'
              ? 'bg-[#ECFDF5] border-[#047857] text-[#064E3B]'
              : recentAlert.kind === 'takeaway'
                ? 'bg-[#FFFBEB] border-[#D97706] text-[#92400E]'
                : 'bg-white border-[#047857] text-[#121A16]'
          }`}
        >
          <div className="flex items-center gap-2.5 text-sm">
            <Bell className="w-4 h-4 shrink-0" />
            <span className="font-semibold font-mono tabular-nums">
              New Order #{recentAlert.orderNumber}
            </span>
            <span className="opacity-70">·</span>
            <span className="font-medium">{recentAlert.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() =>
                playKdsChime(chimeSettings, {
                  orderKind: recentAlert.kind,
                  isBarOrder: recentAlert.isBarOnly,
                })
              }
              className="px-3 py-1.5 rounded-lg bg-white border border-current/20 text-xs font-semibold cursor-pointer"
            >
              Replay Chime
            </button>
            <button
              onClick={() => setRecentAlert(null)}
              aria-label="Dismiss incoming order alert"
              className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {settings.propertyMode !== 'restaurant' && kpis.occupiedCount > 0 && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#047857]">
            <BedDouble className="w-4 h-4" />
            <span>In-House Meal Plan Forecast ({kpis.occupiedCount} occupied rooms)</span>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-[#121A16]">
            <span>Breakfast: <strong>{mealForecast.breakfastPax}</strong> pax</span>
            <span>Lunch: <strong>{mealForecast.lunchPax}</strong> pax</span>
            <span>Dinner: <strong>{mealForecast.dinnerPax}</strong> pax</span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['All', ...KITCHEN_STATIONS].map((st) => (
            <button
              key={st}
              onClick={() => setStationFilter(st)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                stationFilter === st
                  ? 'bg-[#047857] text-white'
                  : 'bg-white border border-[#DCE3DF] text-[#4B5B54] hover:bg-[#EFF4F1]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#4B5B54] cursor-pointer">
          <input
            type="checkbox"
            checked={showCompleted}
            onChange={(e) => setShowCompleted(e.target.checked)}
            className="rounded border-[#C3CEC8] text-[#047857]"
          />
          Show completed tickets
        </label>
      </div>

      {tickets.length === 0 ? (
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-12 text-center">
          <Utensils className="w-8 h-8 text-[#6D7D76] mx-auto mb-3" />
          <p className="font-display font-semibold text-[#121A16] mb-1">Kitchen pass is clear</p>
          <p className="text-xs text-[#6D7D76]">
            New orders from the Storefront, Table QR, or POS register will appear here immediately.
          </p>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
          {tickets.map((order) => {
            const elapsed = formatElapsed(order.createdAt, nowMs);
            const urgency =
              order.status === 'ready' || order.status === 'served'
                ? 'normal'
                : elapsed.minutes >= 14
                  ? 'urgent'
                  : elapsed.minutes >= 8
                    ? 'aging'
                    : 'normal';

            const borderClass =
              urgency === 'urgent'
                ? 'border-[#B91C1C]'
                : urgency === 'aging'
                  ? 'border-[#D97706]'
                  : order.status === 'ready'
                    ? 'border-[#047857]'
                    : 'border-[#DCE3DF]';

            const visibleItems =
              stationFilter === 'All'
                ? order.items
                : order.items.filter((i) => i.station === stationFilter);

            const hasFood = order.items.some((i) => i.station !== 'Espresso Bar');
            const hasBar = order.items.some((i) => i.station === 'Espresso Bar');
            const bsLabel = order.bsDate || adToBs(order.createdAt).iso;

            const isHighlighted = highlightedIds.has(order.id);
            return (
              <div
                key={order.id}
                className={`bg-white border rounded-xl overflow-hidden flex flex-col transition-shadow ${borderClass} ${
                  isHighlighted ? 'ring-2 ring-[#047857] ring-offset-2' : ''
                }`}
              >
                <div
                  className={`px-4 py-3 border-b border-[#DCE3DF] flex items-center justify-between gap-2 ${
                    urgency === 'urgent'
                      ? 'bg-[#FEF2F2]'
                      : urgency === 'aging'
                        ? 'bg-[#FFFBEB]'
                        : order.status === 'ready'
                          ? 'bg-[#ECFDF5]'
                          : 'bg-[#F6F8F7]'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-bold text-[#121A16] tabular-nums">
                        #{order.orderNumber}
                      </span>
                      <span className="text-xs font-medium text-[#4B5B54] capitalize">
                        {order.tableNumber ? `Table ${order.tableNumber}` : order.fulfillment}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#6D7D76] capitalize">
                      {order.deliveryChannel && order.deliveryChannel !== 'direct'
                        ? `${order.deliveryChannel} · `
                        : `${order.source.replace('_', ' ')} · `}
                      {hasFood ? `KOT-${order.kotNumber || order.orderNumber}` : ''}
                      {hasFood && hasBar ? ' · ' : ''}
                      {hasBar ? `BOT-${order.botNumber || order.orderNumber}` : ''}
                    </p>
                    <p className="text-[10px] font-mono text-[#6D7D76]">BS {bsLabel}</p>
                  </div>

                  <div className="text-right">
                    <div
                      className={`inline-flex items-center gap-1 font-mono text-sm font-semibold tabular-nums ${
                        urgency === 'urgent'
                          ? 'text-[#B91C1C]'
                          : urgency === 'aging'
                            ? 'text-[#B45309]'
                            : 'text-[#047857]'
                      }`}
                    >
                      {order.status === 'preparing' ? (
                        <Flame className="w-3.5 h-3.5" />
                      ) : order.status === 'ready' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      {elapsed.label}
                    </div>
                    <p className="text-[10px] font-medium text-[#6D7D76]">
                      {urgency === 'urgent' ? 'Urgent' : urgency === 'aging' ? 'Aging' : 'On Time'}
                    </p>
                  </div>
                </div>

                <div className="p-4 flex-1 space-y-2.5">
                  {visibleItems.map((item, idx) => (
                    <div key={idx} className="flex items-start justify-between gap-2 text-sm">
                      <div>
                        <span className="font-mono font-bold text-[#047857] mr-2 tabular-nums">
                          {item.qty}×
                        </span>
                        <span className="font-medium text-[#121A16]">{item.name}</span>
                        {item.modifiers && item.modifiers.length > 0 && (
                          <p className="text-xs text-[#047857] ml-6 mt-0.5">
                            {item.modifiers.map((m) => m.name).join(' · ')}
                          </p>
                        )}
                        {item.note && (
                          <p className="text-xs text-[#B45309] ml-6 mt-0.5">Note: {item.note}</p>
                        )}
                      </div>
                      <span className="text-[11px] text-[#6D7D76] shrink-0">{item.station}</span>
                    </div>
                  ))}
                  {order.notes && (
                    <div className="mt-3 p-2.5 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309]">
                      Order note: {order.notes}
                    </div>
                  )}
                </div>

                <div className="p-4 pt-3 border-t border-[#DCE3DF] flex items-center gap-2">
                  <div className="flex-1">{renderNextAction(order)}</div>
                  {order.status === 'ready' && (
                    <a
                      href={buildWhatsAppReadyUrl(order, settings)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Send Order Ready on WhatsApp"
                      className="w-11 h-11 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] flex items-center justify-center text-[#047857] hover:bg-[#047857] hover:text-white shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    onClick={() => setSlipOrder({ order, kind: hasFood ? 'KOT' : 'BOT' })}
                    title="Print 80mm KOT/BOT slip"
                    className="w-11 h-11 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-center text-[#4B5B54] hover:text-[#047857] hover:bg-[#ECFDF5] shrink-0 cursor-pointer"
                  >
                    <Printer className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => announceTicket(order)}
                    title="Announce ticket aloud"
                    className="w-11 h-11 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-center text-[#4B5B54] hover:text-[#047857] hover:bg-[#ECFDF5] shrink-0 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {slipOrder && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#DCE3DF] flex items-center justify-between print:hidden">
              <div className="flex gap-1">
                {(['KOT', 'BOT'] as const).map((k) => (
                  <button
                    key={k}
                    onClick={() => setSlipOrder({ ...slipOrder, kind: k })}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                      slipOrder.kind === k ? 'bg-[#047857] text-white' : 'bg-[#F6F8F7] text-[#4B5B54]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
              <button onClick={() => setSlipOrder(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-5 font-mono text-xs space-y-2.5 print-area print-thermal-80">
              <div className="text-center border-b-2 border-dashed border-[#121A16] pb-2">
                <p className="font-bold text-base tracking-wide">
                  {slipOrder.kind} #
                  {slipOrder.kind === 'KOT'
                    ? slipOrder.order.kotNumber || slipOrder.order.orderNumber
                    : slipOrder.order.botNumber || slipOrder.order.orderNumber}{' '}
                  · {slipOrder.kind === 'KOT' ? 'KITCHEN' : 'BAR'}
                </p>
                <p className="font-bold text-sm mt-0.5">
                  {slipOrder.order.tableNumber ? `TABLE ${slipOrder.order.tableNumber}` : slipOrder.order.fulfillment.toUpperCase()}
                  {slipOrder.order.deliveryChannel && slipOrder.order.deliveryChannel !== 'direct'
                    ? ` · ${slipOrder.order.deliveryChannel.toUpperCase()}`
                    : ''}
                </p>
                <p className="text-[10px] text-[#6D7D76]">
                  BS {slipOrder.order.bsDate || adToBs(slipOrder.order.createdAt).iso} ·{' '}
                  {slipOrder.order.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </p>
              </div>
              {(() => {
                const stationItems = slipOrder.order.items.filter((i) =>
                  slipOrder.kind === 'KOT' ? i.station !== 'Espresso Bar' : i.station === 'Espresso Bar'
                );
                return (
                  <>
                    <div className="space-y-1.5">
                      {stationItems.map((i, idx) => {
                        const matched = menu.find((m) => m.sku === i.sku);
                        return (
                          <div key={idx} className="border-b border-dashed border-[#DCE3DF] pb-1.5">
                            <p className="font-bold text-sm leading-tight">{i.qty}× {i.name}</p>
                            {matched?.nameNp && (
                              <p className="text-[11px] text-[#4B5B54] pl-4">{matched.nameNp}</p>
                            )}
                            {i.modifiers?.length ? <p className="text-[10px] pl-4">+ {i.modifiers.map((m) => m.name).join(', ')}</p> : null}
                            {i.note && <p className="text-[10px] font-bold pl-4">Note: {i.note}</p>}
                          </div>
                        );
                      })}
                    </div>
                    <div className="pt-1.5 border-t border-dashed border-[#121A16] flex justify-between text-[11px] font-bold">
                      <span>Total Qty</span>
                      <span>{stationItems.reduce((s, i) => s + i.qty, 0)} items</span>
                    </div>
                  </>
                );
              })()}
            </div>
            <div className="px-4 py-3 bg-[#F6F8F7] border-t border-[#DCE3DF] flex gap-2 print:hidden">
              <button onClick={() => window.print()} className="flex-1 py-2 rounded-lg bg-[#047857] text-white text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer">
                <Printer className="w-3.5 h-3.5" />Print 80mm
              </button>
              <button onClick={() => setSlipOrder(null)} className="px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs cursor-pointer">Close</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
