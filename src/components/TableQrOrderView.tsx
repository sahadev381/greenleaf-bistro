import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  CheckCircle2,
  Minus,
  Plus,
  Receipt,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { CustomizeItemModal } from './CustomizeItemModal';
import { LoyaltyLookupWidget, type LoyaltySelection } from './LoyaltyLookupWidget';
import {
  type AppView,
  type CartItem,
  MENU_CATEGORIES,
  type MenuItem,
  type SelectedModifier,
} from '../types';

interface TableQrOrderViewProps {
  tableNumber: number;
  onChangeTable: (n: number) => void;
  onNavigate: (view: AppView, opts?: { trackOrderId?: string }) => void;
}

export function TableQrOrderView({
  tableNumber,
  onChangeTable,
  onNavigate,
}: TableQrOrderViewProps) {
  const {
    menu,
    tables,
    settings,
    formatMoney,
    evaluateCoupon,
    placeOrder,
    sendTableRequest,
    notify,
  } = useRestaurant();

  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [loyaltySel, setLoyaltySel] = useState<LoyaltySelection>({
    card: null,
    redeemPoints: 0,
    rewardTierId: null,
    discountAmount: 0,
  });
  const [orderNotes, setOrderNotes] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [tipPct, setTipPct] = useState(10);
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState<{ orderId: string; orderNumber: number } | null>(null);

  const currentTable = tables.find((t) => t.number === tableNumber);
  const filteredMenu = useMemo(
    () => menu.filter((m) => m.available && (category === 'All' || m.category === category)),
    [menu, category]
  );

  const count = cart.reduce((s, c) => s + c.qty, 0);
  const subtotal = cart.reduce(
    (s, c) => s + (c.item.price + c.modifiers.reduce((ms, m) => ms + m.priceDelta, 0)) * c.qty,
    0
  );
  const couponEval = evaluateCoupon(appliedCoupon, subtotal);
  const discountAmt = Math.min(subtotal, Number((couponEval.discount + loyaltySel.discountAmount).toFixed(2)));
  const taxable = Math.max(0, subtotal - discountAmt);
  const tax = taxable * settings.taxRate;
  const tipAmt = (taxable * tipPct) / 100;
  const total = taxable + tax + tipAmt;

  const addConfigured = (payload: {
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
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + payload.qty };
        return next;
      }
      return [...prev, { cartKey, ...payload }];
    });
    notify(`Added ${payload.item.name} for Table ${tableNumber}.`);
  };

  const updateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const submitTableOrder = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await placeOrder({
        source: 'table_qr',
        fulfillment: 'dine_in',
        tableNumber,
        customerName: guestName.trim() || `Table ${tableNumber} Guest`,
        customerPhone: guestPhone.trim() || undefined,
        notes: orderNotes,
        couponCode: couponEval.coupon?.code,
        discount: discountAmt,
        loyaltyPointsRedeemed: loyaltySel.redeemPoints > 0 ? loyaltySel.redeemPoints : undefined,
        loyaltyRewardTierId: loyaltySel.rewardTierId || undefined,
        loyaltyDiscount: loyaltySel.discountAmount > 0 ? loyaltySel.discountAmount : undefined,
        loyaltyTier: loyaltySel.card?.tierId,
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
      setConfirmed(res);
      setCart([]);
      setOrderNotes('');
      setAppliedCoupon('');
      setCouponInput('');
      setLoyaltySel({ card: null, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] pb-24">
      <header className="sticky top-0 z-30 bg-white border-b border-[#DCE3DF]">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            onClick={() => onNavigate('storefront')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#4B5B54] hover:text-[#121A16] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Storefront</span>
          </button>

          <div className="flex items-center gap-2">
            <span className="font-display font-bold text-sm text-[#121A16] whitespace-nowrap">
              Table {tableNumber}
            </span>
            <select
              aria-label="Switch table number"
              value={tableNumber}
              onChange={(e) => onChangeTable(Number(e.target.value))}
              className="h-8 px-2 rounded border border-[#DCE3DF] bg-[#F6F8F7] text-xs font-mono text-[#121A16]"
            >
              {tables.map((t) => (
                <option key={t.id} value={t.number}>#{t.number} ({t.zone})</option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-5 space-y-5">
        <section className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <h1 className="font-display text-xl font-bold text-[#121A16]">
            {settings.restaurantName} · Table {tableNumber}
          </h1>
          <p className="text-xs text-[#6D7D76] mb-3">
            {currentTable ? `${currentTable.zone} · ${currentTable.seats} seats` : 'Dine-in QR ordering'} · Customize &amp; send straight to kitchen
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              onClick={() => void sendTableRequest(tableNumber, 'waiter_call')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm font-medium text-[#121A16] hover:bg-[#ECFDF5] hover:border-[#047857] hover:text-[#047857] cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              Call Server
            </button>
            <button
              onClick={() => void sendTableRequest(tableNumber, 'bill_request')}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-sm font-medium text-[#121A16] hover:bg-[#ECFDF5] hover:border-[#047857] hover:text-[#047857] cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              Request Bill
            </button>
          </div>
        </section>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['All', ...MENU_CATEGORIES].map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`min-h-[40px] px-3.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                category === cat ? 'bg-[#047857] text-white' : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="bg-white border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
          {filteredMenu.map((item) => {
            const qtyInCart = cart.filter((c) => c.item.id === item.id).reduce((s, c) => s + c.qty, 0);
            return (
              <div key={item.id} className="p-4 flex items-center gap-3.5">
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.name} referrerPolicy="no-referrer" className="w-20 h-20 rounded-lg object-cover border border-[#DCE3DF] shrink-0" />
                ) : (
                  <div className="w-20 h-20 rounded-lg bg-[#EFF4F1] border border-[#DCE3DF] flex items-center justify-center shrink-0">
                    <span className="font-mono text-[10px] text-[#6D7D76]">{item.sku}</span>
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold text-sm text-[#121A16] truncate">{item.name}</p>
                  {item.nameNp && <p className="text-[11px] font-medium text-[#047857]">{item.nameNp}</p>}
                  <p className="text-xs text-[#6D7D76] line-clamp-2 mt-0.5">{item.description}</p>
                  <p className="font-mono text-sm font-semibold text-[#121A16] tabular-nums mt-1.5">
                    {formatMoney(item.price)}
                  </p>
                </div>

                <div className="flex flex-col gap-1.5 shrink-0">
                  <button
                    onClick={() => setCustomizing(item)}
                    className="min-h-[40px] px-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#047857] hover:text-white cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    {qtyInCart > 0 ? `Add (${qtyInCart})` : 'Customize'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {count > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#DCE3DF] px-4 py-3">
          <div className="max-w-2xl mx-auto">
            <button
              onClick={() => setDrawerOpen(true)}
              className="w-full min-h-[48px] px-5 rounded-lg bg-[#047857] text-white text-sm font-semibold flex items-center justify-between hover:bg-[#065F46] cursor-pointer"
            >
              <span className="inline-flex items-center gap-2"><ShoppingBag className="w-4 h-4" />View Table Order ({count})</span>
              <span className="font-mono tabular-nums">{formatMoney(total)}</span>
            </button>
          </div>
        </div>
      )}

      {customizing && (
        <CustomizeItemModal
          item={customizing}
          onClose={() => setCustomizing(null)}
          onConfirm={addConfigured}
        />
      )}

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/30 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md bg-white rounded-t-xl sm:rounded-xl border border-[#DCE3DF] max-h-[88vh] flex flex-col">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h2 className="font-display font-bold text-[#121A16]">Table {tableNumber} Order</h2>
              <button onClick={() => { setDrawerOpen(false); setConfirmed(null); }} className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {confirmed ? (
              <div className="p-8 text-center">
                <CheckCircle2 className="w-12 h-12 mx-auto text-[#047857] mb-3" />
                <h3 className="font-display text-xl font-bold mb-1">Sent to Kitchen · #{confirmed.orderNumber}</h3>
                <p className="text-sm text-[#4B5B54] mb-6">Your plates are being prepared for Table {tableNumber}.</p>
                <button onClick={() => { const id = confirmed.orderId; setDrawerOpen(false); setConfirmed(null); onNavigate('track', { trackOrderId: id }); }} className="w-full min-h-[44px] rounded-lg bg-[#047857] text-white text-sm font-medium cursor-pointer">
                  Track Live Status
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                  <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
                    {cart.map((c) => {
                      const modPrice = c.modifiers.reduce((s, m) => s + m.priceDelta, 0);
                      return (
                        <div key={c.cartKey} className="p-3 flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-medium text-[#121A16]">{c.item.name}</p>
                            {c.modifiers.length > 0 && (
                              <p className="text-[11px] text-[#047857]">{c.modifiers.map((m) => m.name).join(' · ')}</p>
                            )}
                            <p className="text-xs font-mono text-[#6D7D76] tabular-nums">{formatMoney((c.item.price + modPrice) * c.qty)}</p>
                          </div>
                          <div className="flex items-center gap-1">
                            <button onClick={() => updateQty(c.cartKey, -1)} className="w-8 h-8 rounded border border-[#DCE3DF] flex items-center justify-center cursor-pointer">
                              {c.qty === 1 ? <Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" /> : <Minus className="w-3.5 h-3.5" />}
                            </button>
                            <span className="w-7 text-center text-sm font-mono tabular-nums">{c.qty}</span>
                            <button onClick={() => updateQty(c.cartKey, 1)} className="w-8 h-8 rounded border border-[#DCE3DF] flex items-center justify-center cursor-pointer">
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder="Promo code" className="w-full h-9 pl-8 pr-2 rounded-lg border border-[#DCE3DF] text-xs font-mono uppercase" />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const ev = evaluateCoupon(couponInput, subtotal);
                        if (ev.error) notify(ev.error, 'amber');
                        else if (ev.coupon) { setAppliedCoupon(ev.coupon.code); notify(`Applied ${ev.coupon.code}!`); }
                      }}
                      className="px-3 h-9 rounded-lg border border-[#DCE3DF] text-xs font-semibold cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    {[0, 10, 15, 20].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => setTipPct(pct)}
                        className={`py-1.5 rounded-lg text-xs font-mono border cursor-pointer ${
                          tipPct === pct ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]' : 'border-[#DCE3DF] text-[#4B5B54]'
                        }`}
                      >
                        Tip {pct}%
                      </button>
                    ))}
                  </div>

                  <LoyaltyLookupWidget
                    orderAmount={Math.max(0, subtotal - couponEval.discount)}
                    phoneValue={guestPhone}
                    onPhoneChange={setGuestPhone}
                    selection={loyaltySel}
                    onSelectionChange={setLoyaltySel}
                    compact
                  />

                  <input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Your name (optional)" className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm" />
                  <input value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="Allergies or table notes..." className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm" />
                </div>

                <div className="p-5 border-t border-[#DCE3DF] bg-[#F6F8F7] space-y-2.5 text-xs">
                  <div className="flex justify-between text-[#4B5B54]"><span>Subtotal</span><span className="font-mono">{formatMoney(subtotal)}</span></div>
                  {discountAmt > 0 && <div className="flex justify-between text-[#047857]"><span>Discount</span><span className="font-mono">-{formatMoney(discountAmt)}</span></div>}
                  <div className="flex justify-between text-[#4B5B54]"><span>{settings.taxLabel}</span><span className="font-mono">{formatMoney(tax)}</span></div>
                  {tipAmt > 0 && <div className="flex justify-between text-[#4B5B54]"><span>Tip ({tipPct}%)</span><span className="font-mono">{formatMoney(tipAmt)}</span></div>}
                  <div className="flex justify-between text-sm font-bold text-[#121A16] pt-1 border-t border-[#DCE3DF]">
                    <span>Total</span><span className="font-mono tabular-nums">{formatMoney(total)}</span>
                  </div>
                  <button onClick={() => void submitTableOrder()} disabled={submitting} className="w-full min-h-[46px] rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer">
                    {submitting ? 'Sending Order...' : `Send Order · Table ${tableNumber}`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
