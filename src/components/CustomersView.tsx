import { useMemo, useState } from 'react';
import {
  Award,
  Banknote,
  Mail,
  Megaphone,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { useSaas } from '../context/SaasContext';
import { PromoBroadcastPanel } from './PromoBroadcastPanel';
import { getLoyaltyTier, LOYALTY_MEMBER_TIERS } from '../utils/loyalty';
import { isValidPanNumber } from '../utils/nepal';
import { buildWhatsAppKhataReminderUrl } from '../utils/whatsapp';
import {
  CUSTOMER_SEGMENTS,
  type CustomerRecord,
  type CustomerSegment,
  type KhataLedgerEntry,
  type LoyaltyTierId,
} from '../types';

export function CustomersView() {
  const {
    customers,
    orders,
    khataLedger,
    settings,
    isAdmin,
    formatMoney,
    saveCustomer,
    deleteCustomer,
    recordKhataPayment,
    notify,
  } = useRestaurant();

  const { isFeatureEnabled } = useSaas();
  const whatsappEnabled = isFeatureEnabled('whatsappPromo');
  const [crmTab, setCrmTab] = useState<'directory' | 'broadcast'>('directory');
  const [query, setQuery] = useState('');
  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegment>('all');
  const [tierFilter, setTierFilter] = useState<'all' | LoyaltyTierId>('all');
  const [drawerCus, setDrawerCus] = useState<CustomerRecord | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<CustomerRecord>>({});

  // Receive Khata Payment modal
  const [payOpen, setPayOpen] = useState(false);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<KhataLedgerEntry['method']>('fonepay');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      if (tierFilter !== 'all') {
        const tier = getLoyaltyTier(c.lifetimeLoyaltyPoints ?? c.loyaltyPoints ?? 0);
        if (tier.id !== tierFilter) return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.panNumber || '').toLowerCase().includes(q)
      );
    });
  }, [customers, query, segmentFilter, tierFilter]);

  const stats = useMemo(() => {
    const totalSpent = customers.reduce((s, c) => s + c.totalSpent, 0);
    const vipCount = customers.filter((c) => c.segment === 'VIP').length;
    const totalKhataDue = customers.reduce((s, c) => s + (c.khataBalance ?? 0), 0);
    return { count: customers.length, totalSpent, vipCount, totalKhataDue };
  }, [customers]);

  const openAdd = () => {
    setEditing({
      name: '',
      phone: '',
      email: '',
      address: '',
      panNumber: '',
      segment: 'Regular',
      loyaltyPoints: 0,
      khataBalance: 0,
      creditLimit: 15000,
      totalOrders: 0,
      totalSpent: 0,
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (cus: CustomerRecord) => {
    setEditing({ ...cus });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.name?.trim()) {
      notify('Customer name is required.', 'amber');
      return;
    }
    const pan = (editing.panNumber || '').trim();
    if (pan && !isValidPanNumber(pan)) {
      notify('Customer PAN must be exactly 9 digits.', 'amber');
      return;
    }
    await saveCustomer({
      id: editing.id,
      name: editing.name.trim(),
      phone: (editing.phone || '').trim(),
      email: (editing.email || '').trim(),
      address: (editing.address || '').trim(),
      panNumber: pan || undefined,
      segment: (editing.segment || 'Regular') as CustomerSegment,
      loyaltyPoints: Number(editing.loyaltyPoints || 0),
      khataBalance: Number(editing.khataBalance || 0),
      creditLimit: Number(editing.creditLimit ?? 15000),
      totalOrders: Number(editing.totalOrders || 0),
      totalSpent: Number(editing.totalSpent || 0),
      lastOrderDate: editing.lastOrderDate || '',
      notes: (editing.notes || '').trim(),
    });
    setModalOpen(false);
  };

  const handleReceiveKhata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerCus) return;
    const amt = Number(payAmt);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid payment amount.', 'amber');
      return;
    }
    await recordKhataPayment({
      customer: drawerCus,
      amount: amt,
      method: payMethod,
      reference: payRef.trim() || undefined,
      notes: payNotes.trim() || undefined,
    });
    setDrawerCus({
      ...drawerCus,
      khataBalance: Math.max(0, (drawerCus.khataBalance ?? 0) - amt),
    });
    setPayAmt('');
    setPayRef('');
    setPayNotes('');
    setPayOpen(false);
  };

  const liveDrawerCus = useMemo(
    () => (drawerCus ? customers.find((c) => c.id === drawerCus.id) || drawerCus : null),
    [customers, drawerCus]
  );

  const linkedOrders = useMemo(() => {
    if (!liveDrawerCus) return [];
    const digits = liveDrawerCus.phone.replace(/\D/g, '');
    return orders.filter(
      (o) =>
        o.customerId === liveDrawerCus.id ||
        (digits && o.customerPhone && o.customerPhone.replace(/\D/g, '') === digits) ||
        (o.customerName && o.customerName.toLowerCase() === liveDrawerCus.name.toLowerCase())
    );
  }, [liveDrawerCus, orders]);

  const customerKhataHistory = useMemo(() => {
    if (!liveDrawerCus) return [];
    return khataLedger.filter((k) => k.customerId === liveDrawerCus.id);
  }, [liveDrawerCus, khataLedger]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Customer CRM &amp; Khata Ledger</h2>
          <p className="text-sm text-[#4B5B54]">
            Track repeat diners, 9-digit PAN buyers, loyalty points, and Nepal Khata (due/credit) accounts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-white border border-[#DCE3DF] p-1 rounded-xl">
            <button
              onClick={() => setCrmTab('directory')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                crmTab === 'directory' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Directory &amp; Khata
            </button>
            {whatsappEnabled && (
              <button
                onClick={() => setCrmTab('broadcast')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  crmTab === 'broadcast' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
                }`}
              >
                <Megaphone className="w-3.5 h-3.5" />
                Promo Broadcast
              </button>
            )}
          </div>

          <button
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Customer
          </button>
        </div>
      </div>

      {crmTab === 'broadcast' && whatsappEnabled ? (
        <PromoBroadcastPanel />
      ) : (
        <>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Customers', value: String(stats.count) },
          { label: 'VIP Members', value: String(stats.vipCount), accent: 'emerald' },
          { label: 'Lifetime Spend', value: formatMoney(stats.totalSpent) },
          {
            label: 'Total Khata Receivable',
            value: formatMoney(stats.totalKhataDue),
            accent: stats.totalKhataDue > 0 ? 'amber' : undefined,
          },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-xs text-[#6D7D76] mb-1">{k.label}</p>
            <p
              className={`font-mono text-xl font-bold tabular-nums ${
                k.accent === 'emerald'
                  ? 'text-[#047857]'
                  : k.accent === 'amber'
                    ? 'text-[#B45309]'
                    : 'text-[#121A16]'
              }`}
            >
              {k.value}
            </p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, PAN, email..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...CUSTOMER_SEGMENTS] as const).map((seg) => (
            <button
              key={seg}
              onClick={() => setSegmentFilter(seg)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                segmentFilter === seg
                  ? 'bg-[#047857] text-white'
                  : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              {seg === 'all' ? 'All' : seg}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6D7D76] mr-1">
          <Award className="w-3.5 h-3.5 text-[#047857]" />
          Loyalty Tier:
        </span>
        <button
          onClick={() => setTierFilter('all')}
          className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer border ${
            tierFilter === 'all'
              ? 'bg-[#121A16] text-white border-[#121A16]'
              : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
          }`}
        >
          All Tiers
        </button>
        {LOYALTY_MEMBER_TIERS.map((tier) => (
          <button
            key={tier.id}
            onClick={() => setTierFilter(tier.id)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer border ${
              tierFilter === tier.id
                ? `${tier.badgeBg} ${tier.badgeText} ${tier.badgeBorder} ring-1 ring-current`
                : 'bg-white border-[#DCE3DF] text-[#4B5B54] hover:bg-[#F6F8F7]'
            }`}
          >
            {tier.name} ({tier.earnMultiplier}×)
          </button>
        ))}
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Customer</th>
                <th className="text-left px-4 py-3 font-medium">Contact / PAN</th>
                <th className="text-left px-4 py-3 font-medium">Segment</th>
                <th className="text-right px-4 py-3 font-medium">Khata Due</th>
                <th className="text-right px-4 py-3 font-medium">Limit</th>
                <th className="text-right px-4 py-3 font-medium">Total Spend</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#6D7D76]">
                    No customers found. Add a customer or take a named order on POS.
                  </td>
                </tr>
              ) : (
                filtered.map((cus) => {
                  const due = cus.khataBalance ?? 0;
                  const limit = cus.creditLimit ?? 15000;
                  const lifetimePts = cus.lifetimeLoyaltyPoints ?? cus.loyaltyPoints ?? 0;
                  const tier = getLoyaltyTier(lifetimePts);
                  return (
                    <tr key={cus.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() => setDrawerCus(cus)}
                            className="font-semibold text-[#121A16] hover:text-[#047857] text-left cursor-pointer"
                          >
                            {cus.name}
                          </button>
                          <span
                            title={`Lifetime ${lifetimePts} pts · ${tier.perk}`}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border text-[10px] font-semibold ${tier.badgeBg} ${tier.badgeText} ${tier.badgeBorder}`}
                          >
                            <Award className="w-2.5 h-2.5" />
                            {tier.name} · {tier.earnMultiplier}×
                          </span>
                        </div>
                        <p className="text-[11px] text-[#6D7D76]">
                          {cus.totalOrders} orders · {cus.loyaltyPoints} pts
                          {lifetimePts > cus.loyaltyPoints ? ` (${lifetimePts} lifetime)` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[#4B5B54]">
                        <div>{cus.phone || '—'}</div>
                        {cus.panNumber && <div className="text-[10px] text-[#047857]">PAN: {cus.panNumber}</div>}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-medium ${
                            cus.segment === 'VIP'
                              ? 'text-[#047857]'
                              : cus.segment === 'Corporate'
                                ? 'text-[#1D4ED8]'
                                : 'text-[#4B5B54]'
                          }`}
                        >
                          {cus.segment}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums font-semibold ${
                          due > limit ? 'text-[#B91C1C]' : due > 0 ? 'text-[#B45309]' : 'text-[#6D7D76]'
                        }`}
                      >
                        {formatMoney(due)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6D7D76]">
                        {formatMoney(limit)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold text-[#121A16]">
                        {formatMoney(cus.totalSpent)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                        {due > 0 && (
                          <a
                            href={buildWhatsAppKhataReminderUrl(cus, settings, formatMoney)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Send Khata reminder on WhatsApp"
                            className="inline-flex items-center justify-center p-1.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#047857] hover:text-white align-middle"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        <button
                          onClick={() => setDrawerCus(cus)}
                          className="px-2 py-1 rounded border border-[#DCE3DF] text-[11px] font-medium text-[#121A16] hover:border-[#047857] cursor-pointer"
                        >
                          Khata
                        </button>
                        <button
                          onClick={() => openEdit(cus)}
                          aria-label="Edit customer"
                          className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#047857] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => void deleteCustomer(cus.id)}
                            aria-label="Delete customer"
                            className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white border border-[#DCE3DF] rounded-2xl w-full max-w-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#121A16]">
                {editing.id ? 'Edit Customer' : 'Add Customer'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-5 h-5 text-[#4B5B54]" />
              </button>
            </div>
            <div className="p-6 grid sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#4B5B54] mb-1">Full Name / Company *</label>
                <input
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Phone</label>
                <input
                  value={editing.phone || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, phone: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">9-Digit Buyer PAN</label>
                <input
                  value={editing.panNumber || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, panNumber: e.target.value.replace(/\D/g, '').slice(0, 9) }))}
                  placeholder="Optional"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Email</label>
                <input
                  type="email"
                  value={editing.email || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, email: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Segment</label>
                <select
                  value={editing.segment || 'Regular'}
                  onChange={(e) => setEditing((p) => ({ ...p, segment: e.target.value as CustomerSegment }))}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  {CUSTOMER_SEGMENTS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Khata Credit Limit</label>
                <input
                  type="number"
                  min={0}
                  value={editing.creditLimit ?? 15000}
                  onChange={(e) => setEditing((p) => ({ ...p, creditLimit: Number(e.target.value) }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Loyalty Points</label>
                <input
                  type="number"
                  min={0}
                  value={editing.loyaltyPoints ?? 0}
                  onChange={(e) => setEditing((p) => ({ ...p, loyaltyPoints: Number(e.target.value) }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#4B5B54] mb-1">Delivery Address</label>
                <input
                  value={editing.address || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, address: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#4B5B54] mb-1">Notes / Preferences</label>
                <textarea
                  rows={2}
                  value={editing.notes || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full p-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#DCE3DF] flex justify-end gap-2">
              <button type="button" onClick={() => setModalOpen(false)} className="px-4 h-9 rounded-lg border border-[#DCE3DF] text-xs font-medium cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-5 h-9 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer">
                Save Customer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer Profile & Khata Ledger Drawer */}
      {liveDrawerCus && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="flex-1 bg-[#121A16]/35" onClick={() => setDrawerCus(null)} />
          <div className="w-full max-w-md bg-white h-full border-l border-[#DCE3DF] flex flex-col">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display font-bold text-[#121A16]">{liveDrawerCus.name}</h3>
                  {(() => {
                    const lt = liveDrawerCus.lifetimeLoyaltyPoints ?? liveDrawerCus.loyaltyPoints ?? 0;
                    const t = getLoyaltyTier(lt);
                    return (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-semibold ${t.badgeBg} ${t.badgeText} ${t.badgeBorder}`}
                      >
                        <Award className="w-3 h-3" />
                        {t.name} ({t.earnMultiplier}×)
                      </span>
                    );
                  })()}
                </div>
                {liveDrawerCus.panNumber && (
                  <p className="font-mono text-[11px] text-[#047857]">PAN: {liveDrawerCus.panNumber}</p>
                )}
              </div>
              <button onClick={() => setDrawerCus(null)} className="p-1 cursor-pointer">
                <X className="w-5 h-5 text-[#4B5B54]" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A]">
                  <p className="text-[11px] text-[#B45309]">Khata Due</p>
                  <p className="font-mono text-sm font-bold text-[#B45309] tabular-nums">
                    {formatMoney(liveDrawerCus.khataBalance ?? 0)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF]">
                  <p className="text-[11px] text-[#6D7D76]">Spend</p>
                  <p className="font-mono text-sm font-bold text-[#121A16] tabular-nums">
                    {formatMoney(liveDrawerCus.totalSpent)}
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0]">
                  <p className="text-[11px] text-[#047857] inline-flex items-center gap-1">
                    <Star className="w-3 h-3" /> Points
                  </p>
                  <p className="font-mono text-sm font-bold text-[#047857] tabular-nums">
                    {liveDrawerCus.loyaltyPoints}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => {
                    setPayAmt(String(Math.max(0, liveDrawerCus.khataBalance ?? 0) || ''));
                    setPayOpen(true);
                  }}
                  className="w-full h-10 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#065F46] cursor-pointer"
                >
                  <Banknote className="w-4 h-4" />
                  Receive Khata Payment
                </button>
                {(liveDrawerCus.khataBalance ?? 0) > 0 && (
                  <a
                    href={buildWhatsAppKhataReminderUrl(liveDrawerCus, settings, formatMoney)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-9 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#047857] hover:text-white"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send WhatsApp Khata Reminder
                  </a>
                )}
              </div>

              <div className="space-y-1.5 text-[#4B5B54]">
                {liveDrawerCus.phone && (
                  <p className="flex items-center gap-2 font-mono"><Phone className="w-3.5 h-3.5 text-[#047857]" /> {liveDrawerCus.phone}</p>
                )}
                {liveDrawerCus.email && (
                  <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#047857]" /> {liveDrawerCus.email}</p>
                )}
                {liveDrawerCus.notes && (
                  <div className="p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] text-[#121A16]">
                    {liveDrawerCus.notes}
                  </div>
                )}
              </div>

              <div>
                <p className="font-semibold text-[#121A16] mb-2">Khata Ledger Statement ({customerKhataHistory.length})</p>
                {customerKhataHistory.length === 0 ? (
                  <p className="text-[#6D7D76]">No credit charges or payments recorded yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
                    {customerKhataHistory.map((entry) => (
                      <div key={entry.id} className="p-3 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-medium text-[#121A16] capitalize">
                            {entry.type === 'charge' ? 'Credit Bill Charged' : `Payment (${entry.method})`}
                          </p>
                          <p className="text-[11px] font-mono text-[#6D7D76]">
                            BS {entry.bsDate} {entry.reference ? `· Ref ${entry.reference}` : ''}
                          </p>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums ${
                            entry.type === 'payment' ? 'text-[#047857]' : 'text-[#B45309]'
                          }`}
                        >
                          {entry.type === 'payment' ? '-' : '+'}
                          {formatMoney(entry.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="font-semibold text-[#121A16] mb-2">Matched Order History ({linkedOrders.length})</p>
                {linkedOrders.length === 0 ? (
                  <p className="text-[#6D7D76]">No recent cloud orders matched this customer yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
                    {linkedOrders.map((ord) => (
                      <div key={ord.id} className="p-3 flex items-center justify-between">
                        <div>
                          <p className="font-mono font-semibold text-[#121A16]">
                            {ord.fiscalInvoiceNo || `#${ord.orderNumber}`}
                          </p>
                          <p className="text-[11px] text-[#6D7D76]">
                            {ord.bsDate ? `BS ${ord.bsDate}` : ord.createdAt.toLocaleDateString()} · {ord.status}
                          </p>
                        </div>
                        <span className="font-mono font-semibold text-[#121A16] tabular-nums">{formatMoney(ord.total)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Receive Khata Payment Modal */}
      {payOpen && liveDrawerCus && (
        <div className="fixed inset-0 z-[60] bg-[#121A16]/45 flex items-center justify-center p-4">
          <form
            onSubmit={handleReceiveKhata}
            className="w-full max-w-sm bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#121A16]">Receive Khata Payment</h3>
              <button type="button" onClick={() => setPayOpen(false)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-[#4B5B54]">
              Current due for <strong>{liveDrawerCus.name}</strong>:{' '}
              <span className="font-mono font-bold text-[#B45309]">{formatMoney(liveDrawerCus.khataBalance ?? 0)}</span>
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Amount *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  value={payAmt}
                  onChange={(e) => setPayAmt(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value as KhataLedgerEntry['method'])}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white"
                >
                  <option value="cash">Cash</option>
                  <option value="fonepay">Fonepay QR</option>
                  <option value="esewa">eSewa</option>
                  <option value="khalti">Khalti</option>
                  <option value="card">Card</option>
                  <option value="bank">Bank Transfer</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Reference / Txn ID</label>
              <input
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Notes</label>
              <input
                value={payNotes}
                onChange={(e) => setPayNotes(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayOpen(false)} className="px-4 h-9 rounded-lg border border-[#DCE3DF] cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 h-9 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer">
                Record Payment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
