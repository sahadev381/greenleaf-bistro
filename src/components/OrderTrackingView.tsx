import { useEffect, useState } from 'react';
import { doc, onSnapshot } from '../firebase';
import { ArrowLeft, CheckCircle2, Clock, Flame, Search, Utensils } from 'lucide-react';
import { db, toDateValue } from '../firebase';
import { useRestaurant } from '../context/RestaurantContext';
import type { AppView, OrderStatus, OrderStatusPublic } from '../types';

interface OrderTrackingViewProps {
  initialOrderId?: string;
  onNavigate: (view: AppView) => void;
}

const STEPS: Array<{ status: OrderStatus; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { status: 'new', label: 'Received', icon: Clock },
  { status: 'preparing', label: 'Preparing', icon: Flame },
  { status: 'ready', label: 'Ready', icon: CheckCircle2 },
  { status: 'served', label: 'Completed', icon: Utensils },
];

export function OrderTrackingView({ initialOrderId, onNavigate }: OrderTrackingViewProps) {
  const { orders, settings, formatMoney } = useRestaurant();
  const [lookupId, setLookupId] = useState(initialOrderId || '');
  const [activeId, setActiveId] = useState(initialOrderId || '');
  const [tracked, setTracked] = useState<OrderStatusPublic | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!activeId) {
      setTracked(null);
      return;
    }

    // First check local orders immediately for instant preview feedback
    const localMatch = orders.find(
      (o) => o.id === activeId || String(o.orderNumber) === activeId.replace('#', '')
    );
    if (localMatch) {
      setTracked({
        id: localMatch.id,
        orderNumber: localMatch.orderNumber,
        source: localMatch.source,
        fulfillment: localMatch.fulfillment,
        tableNumber: localMatch.tableNumber,
        itemCount: localMatch.items.reduce((s, i) => s + i.qty, 0),
        total: localMatch.total,
        status: localMatch.status,
        createdAt: localMatch.createdAt,
        updatedAt: localMatch.updatedAt,
      });
      setError('');
    }

    // Subscribe to PII-free public orderStatus document
    const unsub = onSnapshot(
      doc(db, 'orderStatus', activeId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setTracked({
            id: snap.id,
            orderNumber: Number(data.orderNumber ?? 0),
            source: data.source,
            fulfillment: data.fulfillment,
            tableNumber: data.tableNumber !== undefined ? Number(data.tableNumber) : undefined,
            itemCount: Number(data.itemCount ?? 0),
            total: Number(data.total ?? 0),
            status: data.status as OrderStatus,
            createdAt: toDateValue(data.createdAt),
            updatedAt: toDateValue(data.updatedAt),
          });
          setError('');
        } else if (!localMatch) {
          setError('Order ID not found. Check your confirmation number.');
          setTracked(null);
        }
      },
      () => {
        if (!localMatch) {
          setError('Could not find that order.');
        }
      }
    );

    return unsub;
  }, [activeId, orders]);

  const currentIdx = tracked ? STEPS.findIndex((s) => s.status === tracked.status) : -1;

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#121A16]">
      <header className="bg-white border-b border-[#DCE3DF]">
        <div className="max-w-3xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
          <button
            onClick={() => onNavigate('storefront')}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5B54] hover:text-[#121A16] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Storefront
          </button>
          <span className="font-display font-bold text-[#121A16]">{settings.restaurantName}</span>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-12">
        <h1 className="font-display text-3xl font-bold text-[#121A16] mb-2">Track Your Order</h1>
        <p className="text-sm text-[#4B5B54] mb-6">
          Enter your order confirmation ID or pick a recent order to watch kitchen progress live.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setActiveId(lookupId.trim());
          }}
          className="flex gap-2 mb-8"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
              placeholder="e.g. ORD_101 or 101"
              className="w-full h-11 pl-9 pr-3 rounded-lg bg-white border border-[#DCE3DF] font-mono text-sm focus:outline-none focus:border-[#047857]"
            />
          </div>
          <button
            type="submit"
            className="px-5 h-11 rounded-lg bg-[#047857] text-white text-sm font-medium hover:bg-[#065F46] cursor-pointer"
          >
            Track
          </button>
        </form>

        {error && (
          <div className="mb-6 p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#B91C1C]">
            {error}
          </div>
        )}

        {tracked && (
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 lg:p-8 mb-8">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-[#DCE3DF]">
              <div>
                <p className="text-xs text-[#6D7D76]">Live Order Status</p>
                <h2 className="font-display text-2xl font-bold text-[#121A16] font-mono tabular-nums">
                  Order #{tracked.orderNumber}
                </h2>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#6D7D76] capitalize">
                  {tracked.fulfillment.replace('_', ' ')}
                  {tracked.tableNumber ? ` · Table ${tracked.tableNumber}` : ''}
                </p>
                <p className="font-mono text-lg font-semibold text-[#121A16] tabular-nums">
                  {formatMoney(tracked.total)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-8">
              {STEPS.map((step, idx) => {
                const Icon = step.icon;
                const active = idx <= currentIdx && tracked.status !== 'cancelled';
                return (
                  <div
                    key={step.status}
                    className={`p-4 rounded-lg border text-center ${
                      active
                        ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                        : 'bg-[#F6F8F7] border-[#DCE3DF] text-[#6D7D76]'
                    }`}
                  >
                    <Icon className="w-5 h-5 mx-auto mb-2" />
                    <p className="text-sm font-medium">{step.label}</p>
                  </div>
                );
              })}
            </div>

            <div className="text-xs text-[#6D7D76] flex justify-between pt-4 border-t border-[#DCE3DF] font-mono tabular-nums">
              <span>{tracked.itemCount} items</span>
              <span>Updated {tracked.updatedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          </div>
        )}

        {orders.length > 0 && (
          <div>
            <p className="text-xs font-medium text-[#6D7D76] mb-3">Recent Orders</p>
            <div className="bg-white border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
              {orders.slice(0, 5).map((ord) => (
                <button
                  key={ord.id}
                  onClick={() => {
                    setLookupId(ord.id);
                    setActiveId(ord.id);
                  }}
                  className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-[#F6F8F7] transition-colors cursor-pointer"
                >
                  <div>
                    <span className="font-mono text-sm font-semibold text-[#121A16] tabular-nums">
                      #{ord.orderNumber}
                    </span>
                    <span className="text-xs text-[#6D7D76] ml-3 capitalize">
                      {ord.fulfillment.replace('_', ' ')}
                      {ord.tableNumber ? ` · Table ${ord.tableNumber}` : ''}
                    </span>
                  </div>
                  <span className="text-xs font-medium text-[#047857] capitalize">
                    {ord.status}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
