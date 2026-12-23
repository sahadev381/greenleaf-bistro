import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
  Utensils,
  Wifi,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { LoyaltyLookupWidget, type LoyaltySelection } from './LoyaltyLookupWidget';
import { MENU_CATEGORIES, type CartItem, type MenuItem } from '../types';

interface RoomQrGuestViewProps {
  roomNumber: string;
}

const SERVICE_QUICK_BUTTONS = [
  { label: 'Clean Room', note: 'Please clean the room' },
  { label: 'Extra Towels', note: 'Please send fresh towels' },
  { label: 'Laundry Pickup', note: 'Please collect laundry bag' },
  { label: 'Drinking Water', note: 'Please send 2 bottles of water' },
  { label: 'AC / Maintenance', note: 'Room maintenance check requested' },
  { label: 'Wake-Up Call', note: 'Guest requested morning wake-up call' },
];

export function RoomQrGuestView({ roomNumber }: RoomQrGuestViewProps) {
  const { menu, settings, formatMoney, placeOrder, sendRoomRequest, notify } = useRestaurant();

  const [category, setCategory] = useState('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [loyaltySel, setLoyaltySel] = useState<LoyaltySelection>({
    card: null,
    redeemPoints: 0,
    rewardTierId: null,
    discountAmount: 0,
  });
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [doneOrderNo, setDoneOrderNo] = useState<number | null>(null);

  const filtered = useMemo(
    () => menu.filter((m) => m.available && (category === 'All' || m.category === category)),
    [menu, category]
  );

  const addOne = (item: MenuItem) => {
    const key = `${item.id}::::`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.cartKey === key);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 };
        return next;
      }
      return [...prev, { cartKey: key, item, qty: 1, note: '', modifiers: [] }];
    });
    notify(`Added ${item.name}`);
  };

  const totalItems = cart.reduce((s, c) => s + c.qty, 0);
  const subtotal = cart.reduce((s, c) => s + c.item.price * c.qty, 0);
  const netTotal = Math.max(0, Number((subtotal - loyaltySel.discountAmount).toFixed(2)));

  const submitRoomService = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      const res = await placeOrder({
        source: 'room_qr',
        fulfillment: 'dine_in',
        roomNumber,
        customerName: guestName.trim() || `Room ${roomNumber} Guest`,
        customerPhone: guestPhone.trim() || undefined,
        discount: loyaltySel.discountAmount > 0 ? loyaltySel.discountAmount : undefined,
        loyaltyPointsRedeemed: loyaltySel.redeemPoints > 0 ? loyaltySel.redeemPoints : undefined,
        loyaltyRewardTierId: loyaltySel.rewardTierId || undefined,
        loyaltyDiscount: loyaltySel.discountAmount > 0 ? loyaltySel.discountAmount : undefined,
        loyaltyTier: loyaltySel.card?.tierId,
        notes: notes.trim() || `Room Service — Room #${roomNumber}`,
        items: cart.map((c) => ({
          sku: c.item.sku,
          name: c.item.name,
          station: c.item.station,
          price: c.item.price,
          qty: c.qty,
        })),
      });
      void sendRoomRequest(roomNumber, 'room_service', `New Room Service order #${res.orderNumber}`);
      setDoneOrderNo(res.orderNumber);
      setCart([]);
      setNotes('');
      setLoyaltySel({ card: null, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8F7] pb-24">
      <header className="sticky top-0 z-30 bg-[#047857] text-white px-4 py-4">
        <div className="max-w-xl mx-auto flex items-center justify-between">
          <div>
            <p className="font-display font-bold text-base">{settings.restaurantName}</p>
            <p className="font-mono text-xs text-[#A7F3D0]">Room #{roomNumber} · Guest Concierge</p>
          </div>
          {settings.wifiSsid && (
            <div className="text-right text-[10px] font-mono bg-white/15 px-2.5 py-1.5 rounded-lg">
              <div className="inline-flex items-center gap-1"><Wifi className="w-3 h-3" /> {settings.wifiSsid}</div>
              <div>Pass: {settings.wifiPassword || 'Open'}</div>
            </div>
          )}
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-5 space-y-5">
        <section className="bg-white border border-[#DCE3DF] rounded-xl p-4 space-y-3">
          <h2 className="font-display text-sm font-bold text-[#121A16] inline-flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#047857]" />
            Quick Housekeeping &amp; Hotel Requests
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {SERVICE_QUICK_BUTTONS.map((btn) => (
              <button
                key={btn.label}
                onClick={() => void sendRoomRequest(roomNumber, 'housekeeping_request', btn.note)}
                className="min-h-[44px] px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs font-semibold text-[#121A16] hover:border-[#047857] hover:text-[#047857] cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-sm font-bold text-[#121A16] inline-flex items-center gap-1.5">
            <Utensils className="w-4 h-4 text-[#047857]" />
            Order Room Service (Charged to Room Folio)
          </h2>

          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {['All', ...MENU_CATEGORIES].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer ${
                  category === cat ? 'bg-[#047857] text-white' : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
            {filtered.map((item) => (
              <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 rounded-lg object-cover border border-[#DCE3DF] shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-[#EFF4F1] border border-[#DCE3DF] flex items-center justify-center shrink-0">
                      <Utensils className="w-4 h-4 text-[#6D7D76]" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-[#121A16] truncate">{item.name}</p>
                    {item.nameNp && <p className="text-[11px] text-[#6D7D76]">{item.nameNp}</p>}
                    <p className="font-mono text-xs font-bold text-[#047857] mt-0.5">{formatMoney(item.price)}</p>
                  </div>
                </div>
                <button
                  onClick={() => addOne(item)}
                  className="h-9 px-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-xs font-bold shrink-0 cursor-pointer"
                >
                  + Add
                </button>
              </div>
            ))}
          </div>
        </section>
      </main>

      {totalItems > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t border-[#DCE3DF] p-3">
          <button
            onClick={() => setDrawerOpen(true)}
            className="max-w-xl mx-auto w-full h-12 px-5 rounded-xl bg-[#047857] text-white text-sm font-bold flex items-center justify-between cursor-pointer"
          >
            <span className="inline-flex items-center gap-2"><ShoppingBag className="w-4 h-4" />Room Order ({totalItems})</span>
            <span className="font-mono">{formatMoney(subtotal)}</span>
          </button>
        </div>
      )}

      {drawerOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-end sm:items-center justify-center">
          <div className="w-full max-w-md bg-white rounded-t-xl sm:rounded-xl border border-[#DCE3DF] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16]">Room #{roomNumber} Service Order</h3>
              <button onClick={() => { setDrawerOpen(false); setDoneOrderNo(null); }} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            {doneOrderNo ? (
              <div className="text-center py-4 space-y-2">
                <CheckCircle2 className="w-12 h-12 mx-auto text-[#047857]" />
                <p className="font-display font-bold text-lg">Sent to Kitchen · #{doneOrderNo}</p>
                <p className="text-xs text-[#4B5B54]">Your order will be delivered to Room #{roomNumber} and posted to your stay folio.</p>
              </div>
            ) : (
              <>
                <div className="max-h-48 overflow-y-auto divide-y divide-[#DCE3DF]">
                  {cart.map((c) => (
                    <div key={c.cartKey} className="py-2 flex items-center justify-between text-xs">
                      <span>{c.item.name}</span>
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => setCart((p) => p.map((x) => x.cartKey === c.cartKey ? { ...x, qty: x.qty - 1 } : x).filter((x) => x.qty > 0))} className="w-6 h-6 border border-[#DCE3DF] rounded flex items-center justify-center cursor-pointer"><Minus className="w-3 h-3" /></button>
                        <span className="font-mono w-5 text-center">{c.qty}</span>
                        <button onClick={() => setCart((p) => p.map((x) => x.cartKey === c.cartKey ? { ...x, qty: x.qty + 1 } : x))} className="w-6 h-6 border border-[#DCE3DF] rounded flex items-center justify-center cursor-pointer"><Plus className="w-3 h-3" /></button>
                      </div>
                    </div>
                  ))}
                </div>
                <LoyaltyLookupWidget
                  orderAmount={subtotal}
                  phoneValue={guestPhone}
                  onPhoneChange={setGuestPhone}
                  selection={loyaltySel}
                  onSelectionChange={setLoyaltySel}
                  compact
                />
                <input value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Your name (optional)" className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs" />
                <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Spice level / delivery instructions..." className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs" />
                <button disabled={submitting} onClick={() => void submitRoomService()} className="w-full h-11 rounded-lg bg-[#047857] text-white text-sm font-bold cursor-pointer">
                  {submitting ? 'Sending...' : `Send to Kitchen · ${formatMoney(netTotal)}`}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
