import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Leaf,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Trash2,
  Tv,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { CustomizeItemModal } from './CustomizeItemModal';
import { StorefrontRoomsSection } from './StorefrontRoomsSection';
import { LoyaltyLookupWidget, type LoyaltySelection } from './LoyaltyLookupWidget';
import { AdvanceQrPaymentBox, type AdvancePaymentSelection } from './AdvanceQrPaymentBox';
import { HERO_IMAGE_URL } from '../data/starterWorkbook';
import {
  type AppView,
  type CartItem,
  type FulfillmentType,
  MENU_CATEGORIES,
  type MenuItem,
  type SelectedModifier,
  TABLE_ZONES,
  type TableZone,
} from '../types';

interface StorefrontViewProps {
  onNavigate: (view: AppView, opts?: { tableNumber?: number; trackOrderId?: string }) => void;
}

export function StorefrontView({ onNavigate }: StorefrontViewProps) {
  const {
    menu,
    settings,
    frontpage,
    formatMoney,
    evaluateCoupon,
    placeOrder,
    submitReservation,
    notify,
  } = useRestaurant();

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);
  const [reserveOpen, setReserveOpen] = useState(false);

  // Checkout state
  const [fulfillment, setFulfillment] = useState<FulfillmentType>('pickup');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [loyaltySel, setLoyaltySel] = useState<LoyaltySelection>({
    card: null,
    redeemPoints: 0,
    rewardTierId: null,
    discountAmount: 0,
  });
  const [advancePay, setAdvancePay] = useState<AdvancePaymentSelection>({
    enabled: false,
    method: 'fonepay',
    reference: '',
    amount: 0,
  });
  const [tipPct, setTipPct] = useState<number>(10);
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<{ orderId: string; orderNumber: number } | null>(null);

  // Reservation state
  const [resName, setResName] = useState('');
  const [resPhone, setResPhone] = useState('');
  const [resParty, setResParty] = useState(2);
  const [resDate, setResDate] = useState(new Date().toISOString().slice(0, 10));
  const [resTime, setResTime] = useState('12:30');
  const [resZone, setResZone] = useState<TableZone | 'Any'>('Any');
  const [resNotes, setResNotes] = useState('');
  const [resDone, setResDone] = useState(false);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      if (!item.available) return false;
      const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQ =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q);
      return matchesCat && matchesQ;
    });
  }, [menu, selectedCategory, searchQuery]);

  const bagCount = useMemo(() => cart.reduce((sum, c) => sum + c.qty, 0), [cart]);
  const subtotal = useMemo(
    () =>
      cart.reduce((sum, c) => {
        const modSum = c.modifiers.reduce((ms, m) => ms + m.priceDelta, 0);
        return sum + (c.item.price + modSum) * c.qty;
      }, 0),
    [cart]
  );

  const couponEval = evaluateCoupon(appliedCoupon, subtotal);
  const discountAmt = Math.min(
    subtotal,
    Number((couponEval.discount + loyaltySel.discountAmount).toFixed(2))
  );
  const taxable = Math.max(0, subtotal - discountAmt);
  const tax = taxable * settings.taxRate;
  const tipAmt = (taxable * tipPct) / 100;
  const total = taxable + tax + tipAmt;

  const addConfiguredItem = (payload: {
    item: MenuItem;
    qty: number;
    modifiers: SelectedModifier[];
    note: string;
  }) => {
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
    notify(`Added ${payload.item.name} to bag.`);
  };

  const updateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const applyCoupon = () => {
    const ev = evaluateCoupon(couponInput, subtotal);
    if (ev.error) {
      notify(ev.error, 'amber');
      setAppliedCoupon('');
      return;
    }
    if (ev.coupon) {
      setAppliedCoupon(ev.coupon.code);
      notify(`Coupon ${ev.coupon.code} applied!`);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) return;
    if (!customerName.trim()) {
      notify('Please enter your name for the order.', 'amber');
      return;
    }
    if (fulfillment === 'delivery' && !deliveryAddress.trim()) {
      notify('Please enter a delivery address.', 'amber');
      return;
    }

    setSubmitting(true);
    try {
      const result = await placeOrder({
        source: 'storefront',
        fulfillment,
        customerName,
        customerPhone,
        deliveryAddress: fulfillment === 'delivery' ? deliveryAddress : undefined,
        notes: [
          orderNotes.trim(),
          advancePay.enabled && advancePay.reference.trim()
            ? `QR Advance Paid: ${advancePay.method.toUpperCase()} ${formatMoney(advancePay.amount || total)} (Ref: ${advancePay.reference.trim()})`
            : '',
        ]
          .filter(Boolean)
          .join(' | '),
        couponCode: couponEval.coupon?.code,
        discount: discountAmt,
        loyaltyPointsRedeemed: loyaltySel.redeemPoints || undefined,
        loyaltyRewardTierId: loyaltySel.rewardTierId || undefined,
        loyaltyDiscount: loyaltySel.discountAmount || undefined,
        loyaltyTier: loyaltySel.card?.tierId || undefined,
        tip: Number(tipAmt.toFixed(2)),
        items: cart.map((c) => {
          const modPrice = c.modifiers.reduce((s, m) => s + m.priceDelta, 0);
          return {
            sku: c.item.sku,
            name: c.item.name,
            station: c.item.station,
            price: Number((c.item.price + modPrice).toFixed(2)),
            qty: c.qty,
            note: c.note || undefined,
            modifiers: c.modifiers.length > 0 ? c.modifiers : undefined,
          };
        }),
      });
      setConfirmed(result);
      setCart([]);
      setOrderNotes('');
      setAppliedCoupon('');
      setCouponInput('');
      setLoyaltySel({ card: null, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
      setAdvancePay({ enabled: false, method: 'fonepay', reference: '', amount: 0 });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReserveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resName.trim()) return;
    await submitReservation({
      guestName: resName.trim(),
      guestPhone: resPhone.trim() || undefined,
      partySize: resParty,
      date: resDate,
      time: resTime,
      zone: resZone,
      notes: resNotes.trim() || undefined,
    });
    setResDone(true);
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#121A16]">
      {/* Announcement Banner */}
      {frontpage.bannerEnabled && frontpage.bannerText && (
        <div className="bg-[#064E3B] text-white text-xs font-medium text-center px-4 py-2">
          {frontpage.bannerText}
        </div>
      )}

      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#DCE3DF]">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => onNavigate('storefront')}
            className="font-display text-lg font-bold tracking-tight text-[#121A16] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {settings.restaurantName}
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4B5B54]">
            <a href="#menu" className="hover:text-[#047857] transition-colors whitespace-nowrap shrink-0">
              Menu
            </a>
            {settings.propertyMode !== 'restaurant' && (
              <a href="#rooms" className="hover:text-[#047857] transition-colors whitespace-nowrap shrink-0">
                Rooms
              </a>
            )}
            {frontpage.showReserveButton && (
              <button onClick={() => setReserveOpen(true)} className="hover:text-[#047857] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
                Reserve
              </button>
            )}
            <button onClick={() => onNavigate('track')} className="hover:text-[#047857] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Order Status
            </button>
            <button onClick={() => onNavigate('table_qr', { tableNumber: 4 })} className="hover:text-[#047857] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Table QR
            </button>
            <button onClick={() => onNavigate('dashboard')} className="hover:text-[#047857] transition-colors whitespace-nowrap shrink-0 cursor-pointer">
              Operations
            </button>
          </nav>

          <button
            onClick={() => setBagOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#047857] text-white text-sm font-medium hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Bag ({bagCount})</span>
          </button>
        </div>
      </header>

      {/* Hero Split */}
      <section className="bg-white border-b border-[#DCE3DF]">
        <div className="max-w-7xl mx-auto px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-xs font-medium text-[#047857] tracking-wide mb-4">
              {frontpage.heroEyebrow}
            </p>
            <h1 className="font-display text-4xl lg:text-[46px] font-bold leading-[1.1] tracking-tight text-[#121A16] [text-wrap:balance] mb-5">
              {frontpage.heroTitle}
            </h1>
            <p className="text-base text-[#4B5B54] leading-relaxed mb-8 max-w-md">
              {frontpage.heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="#menu"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#047857] text-white text-sm font-medium hover:bg-[#065F46] transition-colors whitespace-nowrap shrink-0"
              >
                {frontpage.heroPrimaryCta}
                <ArrowRight className="w-4 h-4" />
              </a>
              {frontpage.showReserveButton && (
                <button
                  onClick={() => {
                    setResDone(false);
                    setReserveOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#DCE3DF] bg-white text-[#121A16] text-sm font-medium hover:bg-[#F6F8F7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Calendar className="w-4 h-4 text-[#047857]" />
                  {frontpage.heroSecondaryCta}
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('public_display')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[#DCE3DF] bg-white text-[#047857] text-sm font-medium hover:bg-[#ECFDF5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Tv className="w-4 h-4" />
                TV Display Demo
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden bg-[#EFF4F1] border border-[#DCE3DF]">
              <img
                src={frontpage.heroImageUrl || HERO_IMAGE_URL}
                alt={settings.restaurantName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-Width Key Info Strip */}
        <div className="border-t border-[#DCE3DF] bg-[#F6F8F7]">
          <div className="max-w-7xl mx-auto px-6 py-4 grid grid-cols-2 md:grid-cols-4 gap-6 text-sm">
            <div>
              <p className="text-xs text-[#6D7D76]">Hours</p>
              <p className="font-medium text-[#121A16] tabular-nums">{settings.hours}</p>
            </div>
            <div>
              <p className="text-xs text-[#6D7D76]">Location</p>
              <p className="font-medium text-[#121A16]">{settings.address}</p>
            </div>
            <div>
              <p className="text-xs text-[#6D7D76]">Promo Code</p>
              <p className="font-medium text-[#047857] font-mono">{frontpage.promoHighlight}</p>
            </div>
            <div>
              <p className="text-xs text-[#6D7D76]">Active Menu</p>
              <p className="font-medium text-[#121A16] font-mono tabular-nums">
                {menu.filter((m) => m.available).length} dishes
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Menu Section */}
      <section id="menu" className="max-w-7xl mx-auto px-6 py-14">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <h2 className="font-display text-2xl lg:text-3xl font-bold tracking-tight text-[#121A16] mb-1">
              {frontpage.menuTitle}
            </h2>
            <p className="text-sm text-[#4B5B54]">
              {frontpage.menuSubtitle}
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search dishes or drinks..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-white border border-[#DCE3DF] text-sm text-[#121A16] placeholder:text-[#6D7D76] focus:outline-none focus:border-[#047857]"
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8">
          {['All', ...MENU_CATEGORIES].map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#047857] text-white'
                  : 'bg-white text-[#4B5B54] border border-[#DCE3DF] hover:text-[#121A16] hover:bg-[#EFF4F1]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMenu.map((item) => {
            const inBagQty = cart.filter((c) => c.item.id === item.id).reduce((s, c) => s + c.qty, 0);
            return (
              <article
                key={item.id}
                className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5"
              >
                {item.imageUrl ? (
                  <div className="aspect-[4/3] bg-[#EFF4F1] overflow-hidden border-b border-[#DCE3DF]">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div className="aspect-[4/3] bg-[#EFF4F1] border-b border-[#DCE3DF] p-6 flex flex-col justify-between">
                    <div className="flex items-center justify-between text-xs font-mono text-[#6D7D76]">
                      <span>{item.sku}</span>
                      <span>{item.prepMinutes} min</span>
                    </div>
                    <div className="flex items-center gap-3 text-[#047857]">
                      <Leaf className="w-5 h-5 shrink-0" />
                      <span className="font-display text-lg font-semibold text-[#121A16]">
                        {item.category}
                      </span>
                    </div>
                  </div>
                )}

                <div className="p-5 flex flex-col flex-1">
                  <div className="text-xs text-[#6D7D76] mb-1.5 flex items-center gap-1.5">
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.station}</span>
                    {frontpage.showStockBadge && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{item.stockQty} left</span>
                      </>
                    )}
                  </div>

                  <h3 className="font-display text-base font-semibold text-[#121A16]">
                    {item.name}
                  </h3>
                  {item.nameNp && (
                    <p className="text-xs text-[#047857] font-medium mb-1">{item.nameNp}</p>
                  )}
                  <p className="text-sm text-[#4B5B54] leading-relaxed flex-1 mb-5 mt-1">
                    {item.description}
                  </p>

                  <div className="pt-4 border-t border-[#DCE3DF] flex items-center justify-between gap-2">
                    <span className="font-mono text-base font-semibold text-[#121A16] tabular-nums">
                      {formatMoney(item.price)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {frontpage.showCustomizeButton && (
                        <button
                          onClick={() => setCustomizing(item)}
                          disabled={item.stockQty <= 0}
                          className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#DCE3DF] bg-white text-[#4B5B54] text-xs font-medium hover:bg-[#EFF4F1] hover:text-[#121A16] disabled:opacity-40 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Customize
                        </button>
                      )}
                      <button
                        onClick={() => addConfiguredItem({ item, qty: 1, modifiers: [], note: '' })}
                        disabled={item.stockQty <= 0}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0] text-xs font-semibold hover:bg-[#047857] hover:text-white transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {inBagQty > 0 ? `Add (${inBagQty})` : 'Add'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <StorefrontRoomsSection />

      {/* Story / About Section */}
      {frontpage.storyEnabled && (
        <section className="bg-[#ECFDF5]/60 border-t border-[#DCE3DF]">
          <div className="max-w-4xl mx-auto px-6 py-14 text-center space-y-3">
            <p className="text-xs font-semibold text-[#047857] uppercase tracking-wider">Our Story</p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#121A16]">
              {frontpage.storyTitle}
            </h2>
            <p className="text-sm sm:text-base text-[#4B5B54] leading-relaxed">
              {frontpage.storyBody}
            </p>
          </div>
        </section>
      )}

      {/* Clean Footer */}
      <footer className="bg-white border-t border-[#DCE3DF]">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#6D7D76]">
          <div className="text-center sm:text-left space-y-0.5">
            <p className="text-[#121A16] font-medium">{frontpage.footerNote}</p>
            <p>
              {settings.address} · {settings.hours}
              {frontpage.contactPhone ? ` · ${frontpage.contactPhone}` : ''}
              {frontpage.instagramHandle ? ` · ${frontpage.instagramHandle}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <button onClick={() => onNavigate('public_display')} className="hover:text-[#047857] cursor-pointer">TV Display</button>
            <button onClick={() => onNavigate('kiosk')} className="hover:text-[#047857] cursor-pointer">Kiosk</button>
            <button onClick={() => onNavigate('track')} className="hover:text-[#047857] cursor-pointer">Track Order</button>
            <button onClick={() => onNavigate('table_qr', { tableNumber: 4 })} className="hover:text-[#047857] cursor-pointer">Table QR</button>
            <button onClick={() => onNavigate('saas_pricing')} className="hover:text-[#047857] font-semibold text-[#047857] cursor-pointer">SaaS Pricing</button>
            <button onClick={() => onNavigate('dashboard')} className="hover:text-[#047857] cursor-pointer">Operations Login</button>
          </div>
        </div>
      </footer>

      {/* Modifier Customize Modal */}
      {customizing && (
        <CustomizeItemModal
          item={customizing}
          onClose={() => setCustomizing(null)}
          onConfirm={addConfiguredItem}
        />
      )}

      {/* Reserve Table Modal */}
      {reserveOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#121A16]">Reserve a Table</h2>
              <button onClick={() => setReserveOpen(false)} className="w-8 h-8 rounded flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {resDone ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-10 h-10 text-[#047857] mx-auto mb-3" />
                <h3 className="font-display font-bold text-lg text-[#121A16] mb-1">Request Received</h3>
                <p className="text-sm text-[#4B5B54] mb-6">
                  Our host has been notified for {resParty} guests on {resDate} at {resTime}.
                </p>
                <button onClick={() => setReserveOpen(false)} className="w-full py-2.5 rounded-lg bg-[#047857] text-white text-sm font-medium cursor-pointer">
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleReserveSubmit(e)} className="p-6 space-y-3 text-sm">
                <input required value={resName} onChange={(e) => setResName(e.target.value)} placeholder="Full Name" className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]" />
                <input value={resPhone} onChange={(e) => setResPhone(e.target.value)} placeholder="Phone (optional)" className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]" />
                <div className="grid grid-cols-2 gap-3">
                  <input type="date" required value={resDate} onChange={(e) => setResDate(e.target.value)} className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono text-xs" />
                  <input type="time" required value={resTime} onChange={(e) => setResTime(e.target.value)} className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono text-xs" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input type="number" min={1} max={20} value={resParty} onChange={(e) => setResParty(Number(e.target.value) || 2)} className="h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono text-xs" />
                  <select value={resZone} onChange={(e) => setResZone(e.target.value as TableZone | 'Any')} className="h-10 px-3 rounded-lg border border-[#DCE3DF] text-xs bg-white">
                    <option value="Any">Any Seating</option>
                    {TABLE_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
                  </select>
                </div>
                <input value={resNotes} onChange={(e) => setResNotes(e.target.value)} placeholder="Occasion or seating request..." className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-xs" />
                <button type="submit" className="w-full py-2.5 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer">
                  Send Reservation Request
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Slide-Over Bag & Checkout Drawer */}
      {bagOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#121A16]/30 backdrop-blur-[1px]">
          <div className="w-full max-w-md bg-white h-full border-l border-[#DCE3DF] flex flex-col">
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#121A16]">Your Order ({bagCount})</h2>
              <button
                onClick={() => {
                  setBagOpen(false);
                  setConfirmed(null);
                }}
                className="w-9 h-9 rounded-lg flex items-center justify-center text-[#4B5B54] hover:bg-[#EFF4F1] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {confirmed ? (
              <div className="p-8 flex-1 flex flex-col items-center justify-center text-center">
                <div className="w-14 h-14 rounded-xl bg-[#ECFDF5] text-[#047857] flex items-center justify-center mb-4">
                  <CheckCircle2 className="w-7 h-7" />
                </div>
                <h3 className="font-display text-2xl font-bold text-[#121A16] mb-2">
                  Order #{confirmed.orderNumber} Confirmed
                </h3>
                <p className="text-sm text-[#4B5B54] mb-6 max-w-xs">
                  Our kitchen received your customized order and announced it on the pass.
                </p>
                <button
                  onClick={() => {
                    const id = confirmed.orderId;
                    setBagOpen(false);
                    setConfirmed(null);
                    onNavigate('track', { trackOrderId: id });
                  }}
                  className="w-full py-2.5 rounded-lg bg-[#047857] text-white text-sm font-medium hover:bg-[#065F46] cursor-pointer"
                >
                  Track Order Live
                </button>
              </div>
            ) : cart.length === 0 ? (
              <div className="p-8 flex-1 flex flex-col items-center justify-center text-center">
                <ShoppingBag className="w-8 h-8 text-[#6D7D76] mb-3" />
                <p className="text-sm font-medium text-[#121A16] mb-1">Your bag is empty</p>
                <p className="text-xs text-[#6D7D76]">Add or customize dishes from today&apos;s menu.</p>
              </div>
            ) : (
              <form onSubmit={(e) => void handleCheckout(e)} className="flex-1 flex flex-col overflow-hidden">
                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                  <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
                    {cart.map((entry) => {
                      const modPrice = entry.modifiers.reduce((s, m) => s + m.priceDelta, 0);
                      return (
                        <div key={entry.cartKey} className="p-3.5 space-y-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="text-sm font-medium text-[#121A16]">{entry.item.name}</p>
                              {entry.modifiers.length > 0 && (
                                <p className="text-[11px] text-[#047857]">
                                  {entry.modifiers.map((m) => m.name).join(' · ')}
                                </p>
                              )}
                              {entry.note && (
                                <p className="text-[11px] text-[#B45309]">Note: {entry.note}</p>
                              )}
                              <p className="text-xs font-mono text-[#6D7D76] tabular-nums mt-0.5">
                                {formatMoney((entry.item.price + modPrice) * entry.qty)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button type="button" onClick={() => updateQty(entry.cartKey, -1)} className="w-7 h-7 rounded border border-[#DCE3DF] flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer">
                                {entry.qty === 1 ? <Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" /> : <Minus className="w-3.5 h-3.5" />}
                              </button>
                              <span className="w-7 text-center text-sm font-mono tabular-nums">{entry.qty}</span>
                              <button type="button" onClick={() => updateQty(entry.cartKey, 1)} className="w-7 h-7 rounded border border-[#DCE3DF] flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer">
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Coupon Code */}
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="Promo code (MORNING10)"
                        className="w-full h-9 pl-8 pr-2 rounded-lg border border-[#DCE3DF] text-xs font-mono uppercase"
                      />
                    </div>
                    <button type="button" onClick={applyCoupon} className="px-3 h-9 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs font-semibold hover:bg-[#ECFDF5] hover:border-[#047857] cursor-pointer">
                      Apply
                    </button>
                  </div>

                  {/* Tip Selector */}
                  <div>
                    <p className="text-xs font-medium text-[#4B5B54] mb-1.5">Tip</p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[0, 10, 15, 20].map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          onClick={() => setTipPct(pct)}
                          className={`py-1.5 rounded-lg text-xs font-mono font-medium border cursor-pointer ${
                            tipPct === pct ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]' : 'border-[#DCE3DF] text-[#4B5B54]'
                          }`}
                        >
                          {pct}%
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {(['pickup', 'delivery'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setFulfillment(opt)}
                        className={`py-2 rounded-lg text-sm font-medium capitalize border cursor-pointer ${
                          fulfillment === opt ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]' : 'border-[#DCE3DF] text-[#4B5B54]'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  <LoyaltyLookupWidget
                    orderAmount={Math.max(0, subtotal - couponEval.discount)}
                    phoneValue={customerPhone}
                    onPhoneChange={setCustomerPhone}
                    selection={loyaltySel}
                    onSelectionChange={setLoyaltySel}
                    compact
                  />

                  <div className="space-y-2.5">
                    <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Full Name" className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm" />
                    <input type="tel" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="Phone (optional)" className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm" />
                    {fulfillment === 'delivery' && (
                      <input required value={deliveryAddress} onChange={(e) => setDeliveryAddress(e.target.value)} placeholder="Delivery Address" className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm" />
                    )}
                    <input value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="Order notes..." className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm" />
                  </div>

                  <AdvanceQrPaymentBox
                    suggestedAmount={Math.round(total)}
                    label="Optional Pre-Pay via Fonepay / eSewa QR"
                    value={advancePay}
                    onChange={setAdvancePay}
                  />
                </div>

                <div className="p-6 border-t border-[#DCE3DF] bg-[#F6F8F7] space-y-3">
                  <div className="space-y-1 text-xs">
                    <div className="flex justify-between text-[#4B5B54]"><span>Subtotal</span><span className="font-mono tabular-nums">{formatMoney(subtotal)}</span></div>
                    {discountAmt > 0 && (
                      <div className="flex justify-between text-[#047857]">
                        <span>
                          {couponEval.coupon && loyaltySel.discountAmount > 0
                            ? `Coupon (${couponEval.coupon.code}) + Loyalty`
                            : couponEval.coupon
                              ? `Coupon (${couponEval.coupon.code})`
                              : `Loyalty Reward (${loyaltySel.redeemPoints} pts)`}
                        </span>
                        <span className="font-mono tabular-nums">-{formatMoney(discountAmt)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#4B5B54]"><span>{settings.taxLabel} ({(settings.taxRate * 100).toFixed(1)}%)</span><span className="font-mono tabular-nums">{formatMoney(tax)}</span></div>
                    {tipAmt > 0 && (
                      <div className="flex justify-between text-[#4B5B54]"><span>Tip ({tipPct}%)</span><span className="font-mono tabular-nums">{formatMoney(tipAmt)}</span></div>
                    )}
                    <div className="flex justify-between text-base font-bold text-[#121A16] pt-1.5 border-t border-[#DCE3DF]">
                      <span>Total</span><span className="font-mono tabular-nums">{formatMoney(total)}</span>
                    </div>
                  </div>
                  <button type="submit" disabled={submitting} className="w-full py-3 rounded-lg bg-[#047857] text-white text-sm font-medium hover:bg-[#065F46] disabled:opacity-50 cursor-pointer">
                    {submitting ? 'Placing Order...' : `Place ${fulfillment === 'delivery' ? 'Delivery' : 'Pickup'} Order`}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
