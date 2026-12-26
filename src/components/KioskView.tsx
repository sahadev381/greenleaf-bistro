import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Tv,
  Utensils,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { loadDisplayConfig } from '../utils/displayStore';
import { CustomizeItemModal } from './CustomizeItemModal';
import {
  type AppView,
  type CartItem,
  type FulfillmentType,
  MENU_CATEGORIES,
  type MenuItem,
  type SelectedModifier,
} from '../types';

interface KioskViewProps {
  onNavigate: (view: AppView, opts?: { trackOrderId?: string }) => void;
}

type KioskStep = 'attract' | 'order' | 'confirm';

export function KioskView({ onNavigate }: KioskViewProps) {
  const { menu, coupons, settings, formatMoney, evaluateCoupon, placeOrder, notify } = useRestaurant();

  const [displayCfg] = useState(() => loadDisplayConfig());
  const [step, setStep] = useState<KioskStep>('attract');
  const [fulfillment, setFulfillment] = useState<FulfillmentType>('dine_in');
  const [tableNumber, setTableNumber] = useState<number>(1);
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);

  // Checkout details
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [payPref, setPayPref] = useState<'counter' | 'fonepay' | 'esewa'>('counter');
  const [submitting, setSubmitting] = useState(false);

  // Confirmation
  const [confirmed, setConfirmed] = useState<{ orderId: string; orderNumber: number } | null>(null);
  const [trackQrUrl, setTrackQrUrl] = useState('');
  const [confirmCountdown, setConfirmCountdown] = useState(18);

  // Attract slide rotation
  const [slideIdx, setSlideIdx] = useState(0);
  const idleTimerRef = useRef<number | null>(null);

  const attractSlides = useMemo(() => {
    const active = displayCfg.offers.filter((o) => o.active);
    if (active.length > 0) return active;
    return menu.slice(0, 4).map((m) => ({
      id: m.id,
      title: m.name,
      titleNp: m.nameNp || '',
      subtitle: m.description,
      priceTag: formatMoney(m.price),
      imageUrl: m.imageUrl,
      durationSec: 8,
      active: true,
    }));
  }, [displayCfg.offers, menu, formatMoney]);

  useEffect(() => {
    if (step !== 'attract' || attractSlides.length <= 1) return;
    const id = window.setInterval(() => {
      setSlideIdx((i) => (i + 1) % attractSlides.length);
    }, 6500);
    return () => window.clearInterval(id);
  }, [step, attractSlides.length]);

  const resetToAttract = useCallback(() => {
    setCart([]);
    setBagOpen(false);
    setCustomizing(null);
    setGuestName('');
    setGuestPhone('');
    setCouponInput('');
    setAppliedCoupon('');
    setPayPref('counter');
    setConfirmed(null);
    setStep('attract');
  }, []);

  // Auto-return to attract screen after idle timeout
  const bumpIdleTimer = useCallback(() => {
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    if (step === 'order' && displayCfg.kioskIdleSec > 0) {
      idleTimerRef.current = window.setTimeout(() => {
        resetToAttract();
      }, displayCfg.kioskIdleSec * 1000);
    }
  }, [step, displayCfg.kioskIdleSec, resetToAttract]);

  useEffect(() => {
    bumpIdleTimer();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [bumpIdleTimer]);

  // Confirm screen auto-reset countdown
  useEffect(() => {
    if (step !== 'confirm') return;
    setConfirmCountdown(18);
    const id = window.setInterval(() => {
      setConfirmCountdown((c) => {
        if (c <= 1) {
          resetToAttract();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [step, resetToAttract]);

  // Generate tracking QR for confirmed token
  useEffect(() => {
    if (!confirmed) {
      setTrackQrUrl('');
      return;
    }
    const base = window.location.origin + window.location.pathname;
    const url = `${base}?order=${encodeURIComponent(confirmed.orderId)}`;
    QRCode.toDataURL(url, { margin: 1, width: 240, color: { dark: '#064E3B', light: '#FFFFFF' } })
      .then((d) => setTrackQrUrl(d))
      .catch(() => setTrackQrUrl(''));
  }, [confirmed]);

  const filteredMenu = useMemo(() => {
    return menu.filter((item) => {
      if (!item.available) return false;
      return selectedCategory === 'All' || item.category === selectedCategory;
    });
  }, [menu, selectedCategory]);

  const activeCouponBanner = useMemo(() => coupons.find((c) => c.active) || null, [coupons]);

  const bagCount = useMemo(() => cart.reduce((s, c) => s + c.qty, 0), [cart]);
  const subtotal = useMemo(
    () =>
      cart.reduce((s, c) => {
        const modSum = c.modifiers.reduce((ms, m) => ms + m.priceDelta, 0);
        return s + (c.item.price + modSum) * c.qty;
      }, 0),
    [cart]
  );

  const couponEval = evaluateCoupon(appliedCoupon, subtotal);
  const discountAmt = Math.min(subtotal, Number(couponEval.discount.toFixed(2)));
  const taxable = Math.max(0, subtotal - discountAmt);
  const tax = taxable * settings.taxRate;
  const total = taxable + tax;

  const quickAdd = (item: MenuItem) => {
    bumpIdleTimer();
    const cartKey = `${item.id}::::`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.cartKey === cartKey);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + 1 };
        return copy;
      }
      return [...prev, { cartKey, item, qty: 1, note: '', modifiers: [] }];
    });
    notify(`Added ${item.name}`);
  };

  const addConfigured = (payload: {
    item: MenuItem;
    qty: number;
    modifiers: SelectedModifier[];
    note: string;
  }) => {
    bumpIdleTimer();
    const modKey = payload.modifiers.map((m) => m.code).sort().join('|');
    const cartKey = `${payload.item.id}::${modKey}::${payload.note}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.cartKey === cartKey);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: copy[idx].qty + payload.qty };
        return copy;
      }
      return [...prev, { cartKey, ...payload }];
    });
    notify(`Added ${payload.item.name}`);
  };

  const updateQty = (cartKey: string, delta: number) => {
    bumpIdleTimer();
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const handleApplyCoupon = () => {
    const ev = evaluateCoupon(couponInput, subtotal);
    if (ev.error) {
      notify(ev.error, 'amber');
      setAppliedCoupon('');
      return;
    }
    if (ev.coupon) {
      setAppliedCoupon(ev.coupon.code);
      notify(`Applied ${ev.coupon.code}`);
    }
  };

  const handlePlaceKioskOrder = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const payLabel =
        payPref === 'fonepay'
          ? 'Kiosk (Fonepay QR at Counter)'
          : payPref === 'esewa'
            ? 'Kiosk (eSewa at Counter)'
            : 'Kiosk (Pay at Counter)';

      const result = await placeOrder({
        source: 'storefront',
        fulfillment,
        tableNumber: fulfillment === 'dine_in' ? tableNumber : undefined,
        customerName: guestName.trim() || 'Kiosk Guest',
        customerPhone: guestPhone.trim() || undefined,
        notes: payLabel,
        couponCode: couponEval.coupon?.code,
        discount: discountAmt,
        items: cart.map((c) => {
          const modSum = c.modifiers.reduce((s, m) => s + m.priceDelta, 0);
          return {
            sku: c.item.sku,
            name: c.item.name,
            station: c.item.station,
            price: Number((c.item.price + modSum).toFixed(2)),
            qty: c.qty,
            note: c.note || undefined,
            modifiers: c.modifiers.length > 0 ? c.modifiers : undefined,
          };
        }),
      });
      setConfirmed(result);
      setCart([]);
      setBagOpen(false);
      setStep('confirm');
    } catch {
      notify('Could not submit order right now. Please try again.', 'crimson');
    } finally {
      setSubmitting(false);
    }
  };

  // ---------- 1. ATTRACT / SCREENSAVER ----------
  if (step === 'attract') {
    const slide = attractSlides[slideIdx % Math.max(1, attractSlides.length)];
    return (
      <div className="h-screen w-screen relative overflow-hidden bg-[#06120E] text-white flex flex-col justify-between">
        {slide && (
          <img
            src={slide.imageUrl}
            alt={slide.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-70"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/45 to-black/45" />

        {/* Top Bar */}
        <header className="relative z-10 px-6 sm:px-10 py-6 flex items-center justify-between">
          <div>
            <p className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {settings.restaurantName}
            </p>
            <p className="text-xs sm:text-sm text-white/75">
              Self-Service Order Kiosk · आफै अर्डर गर्नुहोस्
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('public_display')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Tv className="w-4 h-4" />
              TV Display
            </button>
            <button
              type="button"
              onClick={() => onNavigate('storefront')}
              className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Exit
            </button>
          </div>
        </header>

        {/* Center Callout */}
        <div className="relative z-10 px-6 sm:px-10 pb-14 space-y-6 max-w-4xl">
          {slide && (
            <div className="space-y-2">
              {slide.priceTag && (
                <p className="font-mono text-xl sm:text-2xl font-bold text-[#34D399] tabular-nums">
                  {slide.priceTag}
                </p>
              )}
              <h1 className="font-display text-4xl sm:text-6xl font-bold leading-tight text-balance">
                {slide.title}
              </h1>
              {slide.titleNp && (
                <p className="text-xl sm:text-2xl text-white/90">{slide.titleNp}</p>
              )}
              {slide.subtitle && (
                <p className="text-sm sm:text-lg text-white/80 max-w-2xl">{slide.subtitle}</p>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-4 pt-2">
            <button
              type="button"
              onClick={() => {
                setFulfillment('dine_in');
                setStep('order');
              }}
              className="px-8 py-5 rounded-2xl bg-[#047857] hover:bg-[#065F46] text-white font-display text-lg sm:text-xl font-bold inline-flex items-center gap-3 shadow-xl cursor-pointer transition-transform active:scale-[0.98]"
            >
              <Utensils className="w-6 h-6" />
              Dine-In · यहाँ खाने
            </button>
            <button
              type="button"
              onClick={() => {
                setFulfillment('pickup');
                setStep('order');
              }}
              className="px-8 py-5 rounded-2xl bg-white hover:bg-[#ECFDF5] text-[#064E3B] font-display text-lg sm:text-xl font-bold inline-flex items-center gap-3 shadow-xl cursor-pointer transition-transform active:scale-[0.98]"
            >
              <ShoppingBag className="w-6 h-6" />
              Takeaway · प्याक लैजाने
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- 2. ORDER TOKEN CONFIRMATION ----------
  if (step === 'confirm' && confirmed) {
    return (
      <div className="min-h-screen bg-[#064E3B] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-lg w-full bg-white text-[#121A16] rounded-3xl p-8 sm:p-10 space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9" />
          </div>

          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#047857]">
              Order Sent to Kitchen · अर्डर सफल भयो
            </p>
            <h2 className="font-mono text-6xl font-extrabold text-[#121A16] tabular-nums">
              #{confirmed.orderNumber}
            </h2>
            <p className="text-sm text-[#4B5B54] pt-1">
              {fulfillment === 'dine_in'
                ? `Dine-In · Table ${tableNumber}`
                : 'Takeaway Pickup Counter'}
            </p>
          </div>

          {trackQrUrl && (
            <div className="p-4 rounded-2xl bg-[#F6F8F7] border border-[#DCE3DF] flex flex-col items-center gap-2">
              <img src={trackQrUrl} alt="Track order QR" className="w-36 h-36 rounded-lg bg-white p-1.5" />
              <p className="text-xs text-[#4B5B54]">
                Scan to track live status on your phone · मोबाइलमा अर्डर हेर्नुहोस्
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={resetToAttract}
              className="w-full h-14 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-display text-base font-bold cursor-pointer"
            >
              Done · Start New Order ({confirmCountdown}s)
            </button>
            <button
              type="button"
              onClick={() => onNavigate('public_display')}
              className="w-full h-12 rounded-xl border border-[#DCE3DF] text-sm font-semibold text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
            >
              View Live Order Status TV
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ---------- 3. INTERACTIVE TOUCH ORDERING ----------
  return (
    <div
      onClick={bumpIdleTimer}
      onTouchStart={bumpIdleTimer}
      className="h-screen w-screen flex flex-col bg-[#F6F8F7] text-[#121A16] overflow-hidden"
    >
      {/* Top Bar */}
      <header className="h-18 px-4 sm:px-6 bg-white border-b border-[#DCE3DF] flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={resetToAttract}
            className="w-11 h-11 rounded-xl border border-[#DCE3DF] flex items-center justify-center text-[#4B5B54] hover:bg-[#F6F8F7] shrink-0 cursor-pointer"
            aria-label="Back to start"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <p className="font-display text-lg font-bold leading-tight truncate">{settings.restaurantName}</p>
            <p className="text-xs text-[#6D7D76]">
              {fulfillment === 'dine_in' ? `Dine-In · Table ${tableNumber}` : 'Takeaway / Pickup'}
            </p>
          </div>
        </div>

        {/* Fulfillment Toggle + Table Number */}
        <div className="hidden md:flex items-center gap-2">
          <div className="flex p-1 bg-[#EFF4F1] rounded-xl">
            <button
              type="button"
              onClick={() => setFulfillment('dine_in')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                fulfillment === 'dine_in' ? 'bg-white text-[#047857] shadow-sm' : 'text-[#4B5B54]'
              }`}
            >
              Dine-In
            </button>
            <button
              type="button"
              onClick={() => setFulfillment('pickup')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                fulfillment === 'pickup' ? 'bg-white text-[#047857] shadow-sm' : 'text-[#4B5B54]'
              }`}
            >
              Takeaway
            </button>
          </div>
          {fulfillment === 'dine_in' && (
            <select
              value={tableNumber}
              onChange={(e) => setTableNumber(Number(e.target.value))}
              className="h-10 px-3 rounded-xl border border-[#DCE3DF] bg-white text-xs font-semibold"
            >
              {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  Table {n}
                </option>
              ))}
            </select>
          )}
        </div>

        <button
          type="button"
          onClick={() => setBagOpen(true)}
          className="h-12 px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <ShoppingBag className="w-4 h-4" />
          <span>{bagCount} Items</span>
          <span className="font-mono tabular-nums opacity-90">· {formatMoney(total)}</span>
        </button>
      </header>

      {/* Active Offer Strip */}
      {activeCouponBanner && (
        <div className="bg-[#064E3B] text-white px-5 py-2 flex items-center justify-center gap-2 text-xs font-medium shrink-0">
          <Tag className="w-3.5 h-3.5 text-[#6EE7B7]" />
          <span>
            Use code <strong className="font-mono text-[#6EE7B7]">{activeCouponBanner.code}</strong> at checkout for{' '}
            {activeCouponBanner.discountType === 'percent'
              ? `${activeCouponBanner.value}% off`
              : `${formatMoney(activeCouponBanner.value)} off`}
          </span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Category Rail */}
        <aside className="lg:w-56 bg-white border-b lg:border-b-0 lg:border-r border-[#DCE3DF] p-3 flex lg:flex-col gap-2 overflow-x-auto lg:overflow-y-auto shrink-0">
          {['All', ...MENU_CATEGORIES].map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-3.5 rounded-xl text-left text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#ECFDF5] text-[#047857] border border-[#047857]'
                    : 'bg-[#F6F8F7] text-[#4B5B54] border border-transparent hover:text-[#121A16]'
                }`}
              >
                {cat === 'All' ? 'All Menu · सबै' : cat}
              </button>
            );
          })}
        </aside>

        {/* Menu Touch Grid */}
        <main className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 pb-24">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5 max-w-6xl mx-auto">
            {filteredMenu.map((item) => (
              <article
                key={item.id}
                className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden flex flex-col hover:border-[#047857] transition-colors"
              >
                <div className="aspect-[4/3] bg-[#EFF4F1] overflow-hidden">
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-[#121A16] leading-snug">
                        {item.name}
                      </h3>
                      {item.nameNp && (
                        <p className="text-xs text-[#6D7D76]">{item.nameNp}</p>
                      )}
                    </div>
                    <span className="font-mono text-base font-bold text-[#047857] tabular-nums shrink-0">
                      {formatMoney(item.price)}
                    </span>
                  </div>
                  <p className="text-xs text-[#4B5B54] line-clamp-2 flex-1">{item.description}</p>
                  <div className="grid grid-cols-2 gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setCustomizing(item)}
                      className="h-11 rounded-xl border border-[#DCE3DF] text-xs font-semibold text-[#121A16] hover:bg-[#F6F8F7] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Customize
                    </button>
                    <button
                      type="button"
                      onClick={() => quickAdd(item)}
                      className="h-11 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </main>
      </div>

      {/* Slide-Over Cart / Checkout Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white h-full flex flex-col">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold">Your Order · तपाईंको अर्डर</h2>
                <p className="text-xs text-[#6D7D76]">
                  {fulfillment === 'dine_in' ? `Dine-In · Table ${tableNumber}` : 'Takeaway Pickup'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBagOpen(false)}
                className="w-10 h-10 rounded-xl border border-[#DCE3DF] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {cart.length === 0 ? (
                <div className="text-center py-12 text-[#6D7D76] space-y-2">
                  <Sparkles className="w-8 h-8 mx-auto opacity-50" />
                  <p className="text-sm font-medium">Your tray is empty. Tap items to add.</p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-xl">
                    {cart.map((c) => {
                      const modPrice = c.modifiers.reduce((s, m) => s + m.priceDelta, 0);
                      return (
                        <div key={c.cartKey} className="p-3.5 flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[#121A16]">{c.item.name}</p>
                            {c.modifiers.length > 0 && (
                              <p className="text-[11px] text-[#6D7D76]">
                                {c.modifiers.map((m) => m.name).join(', ')}
                              </p>
                            )}
                            <p className="font-mono text-xs text-[#047857] mt-0.5 tabular-nums">
                              {formatMoney((c.item.price + modPrice) * c.qty)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => updateQty(c.cartKey, -1)}
                              className="w-8 h-8 rounded-lg border border-[#DCE3DF] flex items-center justify-center cursor-pointer"
                            >
                              {c.qty === 1 ? <Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" /> : <Minus className="w-3.5 h-3.5" />}
                            </button>
                            <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
                              {c.qty}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateQty(c.cartKey, 1)}
                              className="w-8 h-8 rounded-lg border border-[#DCE3DF] flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Coupon */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      placeholder="Promo code (e.g. MORNING10)"
                      className="flex-1 h-11 px-3 rounded-xl border border-[#DCE3DF] text-xs font-mono uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      className="px-4 h-11 rounded-xl border border-[#047857] text-[#047857] text-xs font-semibold cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>

                  {/* Optional Guest Info */}
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Your name (optional)"
                      className="h-11 px-3 rounded-xl border border-[#DCE3DF] text-xs"
                    />
                    <input
                      type="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="Phone (optional)"
                      className="h-11 px-3 rounded-xl border border-[#DCE3DF] text-xs"
                    />
                  </div>

                  {/* Payment Preference */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#4B5B54]">How will you pay?</p>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { id: 'counter', label: 'At Counter' },
                          { id: 'fonepay', label: 'Fonepay QR' },
                          { id: 'esewa', label: 'eSewa' },
                        ] as const
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setPayPref(p.id)}
                          className={`py-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                            payPref === p.id
                              ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                              : 'border-[#DCE3DF] text-[#4B5B54]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-5 border-t border-[#DCE3DF] bg-[#F6F8F7] space-y-3">
                <div className="space-y-1 text-xs">
                  <div className="flex justify-between text-[#4B5B54]">
                    <span>Subtotal</span>
                    <span className="font-mono tabular-nums">{formatMoney(subtotal)}</span>
                  </div>
                  {discountAmt > 0 && (
                    <div className="flex justify-between text-[#047857] font-medium">
                      <span>Discount ({appliedCoupon})</span>
                      <span className="font-mono tabular-nums">-{formatMoney(discountAmt)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#4B5B54]">
                    <span>{settings.taxLabel} ({(settings.taxRate * 100).toFixed(0)}%)</span>
                    <span className="font-mono tabular-nums">{formatMoney(tax)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-[#121A16] pt-2 border-t border-[#DCE3DF]">
                    <span>Total · जम्मा</span>
                    <span className="font-mono tabular-nums">{formatMoney(total)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handlePlaceKioskOrder()}
                  className="w-full h-14 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white font-display text-base font-bold disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? 'Sending Order...' : `Place Order · ${formatMoney(total)}`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {customizing && (
        <CustomizeItemModal
          item={customizing}
          onClose={() => setCustomizing(null)}
          onConfirm={(payload) => {
            addConfigured(payload);
            setCustomizing(null);
          }}
        />
      )}
    </div>
  );
}
