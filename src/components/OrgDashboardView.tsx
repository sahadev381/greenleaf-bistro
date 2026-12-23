import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BedDouble,
  Bell,
  Calendar,
  CalendarHeart,
  CreditCard,
  FileCheck2,
  Globe,
  Moon,
  Plus,
  Receipt,
  ShoppingCart,
  Sparkles,
  Truck,
  Users,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { useHotel } from '../context/HotelContext';
import type { AppView } from '../types';

interface OrgDashboardViewProps {
  onNavigate: (view: AppView) => void;
}

export function OrgDashboardView({ onNavigate }: OrgDashboardViewProps) {
  const {
    settings,
    orders,
    purchases,
    customers,
    suppliers,
    inventory,
    reservations,
    alerts,
    formatMoney,
  } = useRestaurant();
  const { kpis: hotelKpis, roomBookingRequests, banquets } = useHotel();
  const pendingWebRooms = roomBookingRequests.filter((r) => r.status === 'pending').length;
  const upcomingBanquets = banquets.filter((b) => b.status === 'confirmed' || b.status === 'inquiry').length;

  const stats = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const activeOrders = orders.filter((o) => o.status !== 'cancelled');
    const todaySales = activeOrders
      .filter((o) => o.createdAt.toISOString().slice(0, 10) === today)
      .reduce((s, o) => s + o.total, 0);
    const openOrders = activeOrders.filter((o) => ['new', 'preparing', 'ready'].includes(o.status)).length;
    const unpaidSales = activeOrders
      .filter((o) => o.paymentStatus === 'unpaid')
      .reduce((s, o) => s + o.total, 0);

    const openPOs = purchases.filter((p) => p.status === 'ordered' || p.status === 'draft').length;
    const payablesDue = purchases
      .filter((p) => p.status !== 'cancelled')
      .reduce((s, p) => s + Math.max(0, p.total - p.amountPaid), 0);

    const lowStock = inventory.filter((i) => i.onHand <= i.reorderLevel);
    const unreadAlerts = alerts.filter((a) => !a.read).length;
    const pendingRes = reservations.filter((r) => r.status === 'pending' || r.status === 'confirmed').length;

    return {
      todaySales,
      openOrders,
      unpaidSales,
      openPOs,
      payablesDue,
      lowStock,
      unreadAlerts,
      pendingRes,
      totalRevenue: activeOrders.reduce((s, o) => s + o.total, 0),
    };
  }, [orders, purchases, inventory, alerts, reservations]);

  const recentOrders = orders.slice(0, 5);
  const recentPOs = purchases.slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            {settings.restaurantName} Overview
          </h2>
          <p className="text-sm text-[#4B5B54]">
            Live snapshot across sales, purchases, inventory, customers, suppliers, and front-of-house.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => onNavigate('pos')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Sale (POS)
          </button>
          <button
            onClick={() => onNavigate('purchases')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingCart className="w-3.5 h-3.5 text-[#047857]" />
            New Purchase
          </button>
          <button
            onClick={() => onNavigate('frontpage')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#047857]" />
            Edit Frontpage
          </button>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: "Today's Sales",
            value: formatMoney(stats.todaySales),
            meta: `${stats.openOrders} open kitchen tickets`,
            action: () => onNavigate('sales'),
          },
          {
            label: 'Supplier Payables',
            value: formatMoney(stats.payablesDue),
            meta: `${stats.openPOs} open purchase orders`,
            action: () => onNavigate('purchases'),
          },
          {
            label: 'Customers & CRM',
            value: String(customers.length),
            meta: `${suppliers.length} active suppliers`,
            action: () => onNavigate('customers'),
          },
          {
            label: 'Low Stock SKUs',
            value: String(stats.lowStock.length),
            meta: `${stats.unreadAlerts} unread alerts · ${stats.pendingRes} bookings`,
            warn: stats.lowStock.length > 0,
            action: () => onNavigate('excel'),
          },
        ].map((card) => (
          <button
            key={card.label}
            onClick={card.action}
            className="text-left bg-white border border-[#DCE3DF] rounded-xl p-5 hover:border-[#047857] transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-[#6D7D76] mb-1.5">{card.label}</p>
            <p
              className={`font-mono text-2xl font-bold tabular-nums ${
                card.warn ? 'text-[#B45309]' : 'text-[#121A16]'
              }`}
            >
              {card.value}
            </p>
            <p className="text-xs text-[#4B5B54] mt-1">{card.meta}</p>
          </button>
        ))}
      </div>

      {settings.propertyMode !== 'restaurant' && (
        <section className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#121A16] inline-flex items-center gap-2">
                <BedDouble className="w-4 h-4 text-[#047857]" />
                Hotel Operations Snapshot
              </h3>
              <p className="text-xs text-[#6D7D76]">
                Live room revenue, occupancy, arrivals/departures, housekeeping readiness, and direct web bookings.
              </p>
            </div>
            <button
              onClick={() => onNavigate('hotel_frontdesk')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
            >
              Open Front Desk <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Occupancy', value: `${hotelKpis.occupancyPct.toFixed(0)}%`, sub: `${hotelKpis.occupiedCount}/${hotelKpis.totalRooms} rooms` },
              { label: 'ADR', value: formatMoney(hotelKpis.adr), sub: 'Avg Daily Rate' },
              { label: 'RevPAR', value: formatMoney(hotelKpis.revpar), sub: 'Rev / Avail Room' },
              { label: 'Arrivals / Dep.', value: `${hotelKpis.arrivalsToday} / ${hotelKpis.departuresToday}`, sub: 'Today schedule' },
              { label: 'Dirty / OOO', value: `${hotelKpis.dirtyCount} / ${hotelKpis.oooCount}`, sub: 'Housekeeping queue', warn: hotelKpis.dirtyCount > 0 },
              { label: 'Web Requests', value: String(pendingWebRooms), sub: `${upcomingBanquets} banquets`, warn: pendingWebRooms > 0 },
            ].map((m) => (
              <div key={m.label} className="rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] p-3">
                <p className="text-[11px] text-[#6D7D76]">{m.label}</p>
                <p className={`font-mono text-lg font-bold tabular-nums ${m.warn ? 'text-[#B45309]' : 'text-[#121A16]'}`}>
                  {m.value}
                </p>
                <p className="text-[10px] text-[#4B5B54]">{m.sub}</p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {[
              { label: 'Front Desk & Tape Chart', icon: BedDouble, view: 'hotel_frontdesk' as AppView },
              { label: 'Housekeeping', icon: Sparkles, view: 'hotel_housekeeping' as AppView },
              { label: 'Night Audit & FX', icon: Moon, view: 'hotel_night_audit' as AppView },
              { label: 'Police KYC Register', icon: FileCheck2, view: 'hotel_kyc_register' as AppView },
              { label: 'Banquet & Halls', icon: CalendarHeart, view: 'hotel_banquet' as AppView },
            ].map((btn) => {
              const Icon = btn.icon;
              return (
                <button
                  key={btn.label}
                  onClick={() => onNavigate(btn.view)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#ECFDF5] hover:border-[#047857] hover:text-[#047857] cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 text-[#047857]" />
                  {btn.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Action Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Sales & Invoices', icon: Receipt, view: 'sales' as AppView },
          { label: 'Purchases (PO)', icon: ShoppingCart, view: 'purchases' as AppView },
          { label: 'Customers', icon: Users, view: 'customers' as AppView },
          { label: 'Suppliers', icon: Truck, view: 'suppliers' as AppView },
          { label: 'POS Register', icon: CreditCard, view: 'pos' as AppView },
          { label: 'Reservations', icon: Calendar, view: 'qr_studio' as AppView },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              onClick={() => onNavigate(item.view)}
              className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl bg-white border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#ECFDF5] hover:border-[#047857] hover:text-[#047857] transition-colors cursor-pointer"
            >
              <Icon className="w-4 h-4 shrink-0 text-[#047857]" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Two-Column Activity Section */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
            <div>
              <h3 className="font-display font-bold text-[#121A16]">Recent Sales &amp; Invoices</h3>
              <p className="text-xs text-[#6D7D76]">
                Unpaid receivables: <span className="font-mono tabular-nums">{formatMoney(stats.unpaidSales)}</span>
              </p>
            </div>
            <button
              onClick={() => onNavigate('sales')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#047857] hover:underline cursor-pointer"
            >
              View all <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#F6F8F7] text-[#4B5B54] border-b border-[#DCE3DF]">
                <tr>
                  <th className="text-left px-4 py-2.5 font-medium">Invoice</th>
                  <th className="text-left px-4 py-2.5 font-medium">Customer</th>
                  <th className="text-left px-4 py-2.5 font-medium">Channel</th>
                  <th className="text-left px-4 py-2.5 font-medium">Payment</th>
                  <th className="text-right px-4 py-2.5 font-medium">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {recentOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#121A16] tabular-nums">
                      {settings.invoicePrefix || 'INV-'}{ord.orderNumber}
                    </td>
                    <td className="px-4 py-3 text-[#121A16]">{ord.customerName || 'Walk-in Guest'}</td>
                    <td className="px-4 py-3 text-[#4B5B54] capitalize">{ord.source.replace('_', ' ')}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium capitalize ${
                          ord.paymentStatus === 'paid' ? 'text-[#047857]' : 'text-[#B45309]'
                        }`}
                      >
                        {ord.paymentStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#121A16] tabular-nums">
                      {formatMoney(ord.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16]">Recent Purchases</h3>
              <button
                onClick={() => onNavigate('purchases')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#047857] hover:underline cursor-pointer"
              >
                Manage <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="divide-y divide-[#DCE3DF]">
              {recentPOs.map((po) => (
                <div key={po.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#121A16]">{po.poNumber}</p>
                    <p className="text-[#4B5B54] truncate">{po.supplierName}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono font-semibold text-[#121A16] tabular-nums">
                      {formatMoney(po.total)}
                    </p>
                    <p
                      className={`capitalize font-medium ${
                        po.status === 'received'
                          ? 'text-[#047857]'
                          : po.status === 'cancelled'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {po.status}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {stats.lowStock.length > 0 && (
            <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#92400E] flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Low Stock Attention ({stats.lowStock.length})
                </p>
                <button
                  onClick={() => onNavigate('purchases')}
                  className="text-xs font-semibold text-[#92400E] underline cursor-pointer"
                >
                  Restock PO
                </button>
              </div>
              <div className="space-y-1 text-xs text-[#92400E] font-mono tabular-nums">
                {stats.lowStock.slice(0, 4).map((i) => (
                  <div key={i.id} className="flex justify-between">
                    <span className="font-sans">{i.ingredient}</span>
                    <span>
                      {i.onHand}/{i.reorderLevel} {i.unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {stats.unreadAlerts > 0 && (
            <button
              onClick={() => onNavigate('alerts')}
              className="w-full bg-white border border-[#DCE3DF] rounded-xl p-4 flex items-center justify-between text-left hover:border-[#047857] cursor-pointer"
            >
              <div className="flex items-center gap-2.5 text-xs">
                <Bell className="w-4 h-4 text-[#047857]" />
                <span className="font-medium text-[#121A16]">
                  {stats.unreadAlerts} unread staff notification{stats.unreadAlerts > 1 ? 's' : ''}
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-[#047857]" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
