import { useMemo, useState } from 'react';
import {
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import {
  PAYMENT_TERMS_LIST,
  type AppView,
  type Supplier,
  type SupplierPaymentTerms,
} from '../types';

interface SuppliersViewProps {
  onNavigate: (view: AppView) => void;
}

export function SuppliersView({ onNavigate }: SuppliersViewProps) {
  const {
    suppliers,
    purchases,
    isAdmin,
    formatMoney,
    saveSupplier,
    deleteSupplier,
    notify,
  } = useRestaurant();

  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Partial<Supplier>>({});
  const [drawerSup, setDrawerSup] = useState<Supplier | null>(null);

  const payablesMap = useMemo(() => {
    const map = new Map<string, number>();
    for (const po of purchases) {
      if (po.status === 'cancelled') continue;
      const due = Math.max(0, po.total - po.amountPaid);
      map.set(po.supplierId, (map.get(po.supplierId) ?? 0) + due);
    }
    return map;
  }, [purchases]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q)
    );
  }, [suppliers, query]);

  const totalPayables = useMemo(
    () =>
      suppliers.reduce((sum, s) => sum + s.openingBalance + (payablesMap.get(s.id) ?? 0), 0),
    [suppliers, payablesMap]
  );

  const openAdd = () => {
    setEditing({
      code: `SUP-${String(suppliers.length + 1).padStart(2, '0')}`,
      name: '',
      contactPerson: '',
      phone: '',
      email: '',
      address: '',
      category: 'Produce',
      taxId: '',
      paymentTerms: 'Net 7',
      openingBalance: 0,
      active: true,
      notes: '',
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing.name?.trim()) {
      notify('Supplier name is required.', 'amber');
      return;
    }
    await saveSupplier({
      id: editing.id || `SUP_${(editing.code || Date.now().toString(36)).toUpperCase()}`,
      code: (editing.code || 'SUP-01').toUpperCase(),
      name: editing.name.trim(),
      contactPerson: (editing.contactPerson || '').trim(),
      phone: (editing.phone || '').trim(),
      email: (editing.email || '').trim(),
      address: (editing.address || '').trim(),
      category: (editing.category || 'Produce').trim(),
      taxId: (editing.taxId || '').trim(),
      paymentTerms: (editing.paymentTerms || 'Net 7') as SupplierPaymentTerms,
      openingBalance: Number(editing.openingBalance || 0),
      active: editing.active !== false,
      notes: (editing.notes || '').trim(),
    });
    setModalOpen(false);
  };

  const supPos = useMemo(
    () => (drawerSup ? purchases.filter((p) => p.supplierId === drawerSup.id) : []),
    [drawerSup, purchases]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Suppliers &amp; Vendors</h2>
          <p className="text-sm text-[#4B5B54]">
            Vendor directory with payment terms, tax IDs, running payables balance, and purchase order history.
          </p>
        </div>

        <button
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Supplier
        </button>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76] mb-1">Active Suppliers</p>
          <p className="font-mono text-xl font-bold text-[#121A16] tabular-nums">
            {suppliers.filter((s) => s.active).length}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76] mb-1">Total Payables Due</p>
          <p className="font-mono text-xl font-bold text-[#B45309] tabular-nums">
            {formatMoney(totalPayables)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-[#6D7D76] mb-1">Purchase Orders Logged</p>
          <p className="font-mono text-xl font-bold text-[#121A16] tabular-nums">
            {purchases.length}
          </p>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search vendor, code, category..."
          className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
        />
      </div>

      {/* Table */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Vendor</th>
                <th className="text-left px-4 py-3 font-medium">Category</th>
                <th className="text-left px-4 py-3 font-medium">Contact</th>
                <th className="text-left px-4 py-3 font-medium">Terms</th>
                <th className="text-right px-4 py-3 font-medium">Balance Due</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {filtered.map((s) => {
                const due = s.openingBalance + (payablesMap.get(s.id) ?? 0);
                return (
                  <tr key={s.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setDrawerSup(s)}
                        className="font-semibold text-[#121A16] hover:text-[#047857] text-left cursor-pointer"
                      >
                        {s.name}
                      </button>
                      <p className="font-mono text-[11px] text-[#6D7D76]">{s.code}</p>
                    </td>
                    <td className="px-4 py-3 text-[#4B5B54]">{s.category}</td>
                    <td className="px-4 py-3">
                      <p className="text-[#121A16]">{s.contactPerson || '—'}</p>
                      <p className="font-mono text-[11px] text-[#6D7D76]">{s.phone}</p>
                    </td>
                    <td className="px-4 py-3 font-mono text-[#4B5B54]">{s.paymentTerms}</td>
                    <td className={`px-4 py-3 text-right font-mono font-semibold tabular-nums ${due > 0 ? 'text-[#B45309]' : 'text-[#047857]'}`}>
                      {formatMoney(due)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                      <button
                        onClick={() => {
                          setEditing({ ...s });
                          setModalOpen(true);
                        }}
                        aria-label="Edit supplier"
                        className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#047857] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => void deleteSupplier(s.id)}
                          aria-label="Delete supplier"
                          className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSave}
            className="bg-white border border-[#DCE3DF] rounded-2xl w-full max-w-lg overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#121A16]">
                {editing.id ? 'Edit Supplier' : 'Add Supplier'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-5 h-5 text-[#4B5B54]" />
              </button>
            </div>
            <div className="p-6 grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Vendor Code</label>
                <input
                  required
                  value={editing.code || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, code: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Category</label>
                <input
                  value={editing.category || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, category: e.target.value }))}
                  placeholder="Produce, Dairy, Beverage..."
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#4B5B54] mb-1">Company Name *</label>
                <input
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, name: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Contact Person</label>
                <input
                  value={editing.contactPerson || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, contactPerson: e.target.value }))}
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
                <label className="block font-medium text-[#4B5B54] mb-1">Email</label>
                <input
                  type="email"
                  value={editing.email || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, email: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Payment Terms</label>
                <select
                  value={editing.paymentTerms || 'Net 7'}
                  onChange={(e) => setEditing((p) => ({ ...p, paymentTerms: e.target.value as SupplierPaymentTerms }))}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  {PAYMENT_TERMS_LIST.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Tax / VAT ID</label>
                <input
                  value={editing.taxId || ''}
                  onChange={(e) => setEditing((p) => ({ ...p, taxId: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Opening Balance</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={editing.openingBalance ?? 0}
                  onChange={(e) => setEditing((p) => ({ ...p, openingBalance: Number(e.target.value) }))}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#4B5B54] mb-1">Notes</label>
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
                Save Supplier
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Supplier Ledger Drawer */}
      {drawerSup && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="flex-1 bg-[#121A16]/35" onClick={() => setDrawerSup(null)} />
          <div className="w-full max-w-md bg-white h-full border-l border-[#DCE3DF] flex flex-col">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-[#121A16]">{drawerSup.name}</h3>
                <p className="font-mono text-[11px] text-[#6D7D76]">{drawerSup.code} · {drawerSup.paymentTerms}</p>
              </div>
              <button onClick={() => setDrawerSup(null)} className="p-1 cursor-pointer">
                <X className="w-5 h-5 text-[#4B5B54]" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="space-y-1.5 text-[#4B5B54]">
                {drawerSup.phone && (
                  <p className="flex items-center gap-2 font-mono"><Phone className="w-3.5 h-3.5 text-[#047857]" /> {drawerSup.phone}</p>
                )}
                {drawerSup.email && (
                  <p className="flex items-center gap-2"><Mail className="w-3.5 h-3.5 text-[#047857]" /> {drawerSup.email}</p>
                )}
                {drawerSup.address && <p>{drawerSup.address}</p>}
                {drawerSup.notes && (
                  <div className="p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] text-[#121A16] mt-2">
                    {drawerSup.notes}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="font-semibold text-[#121A16]">Purchase Order Ledger ({supPos.length})</p>
                  <button
                    onClick={() => {
                      setDrawerSup(null);
                      onNavigate('purchases');
                    }}
                    className="inline-flex items-center gap-1 text-[#047857] font-medium cursor-pointer"
                  >
                    <ShoppingCart className="w-3.5 h-3.5" /> New PO
                  </button>
                </div>
                {supPos.length === 0 ? (
                  <p className="text-[#6D7D76]">No purchase orders logged for this vendor yet.</p>
                ) : (
                  <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
                    {supPos.map((po) => (
                      <div key={po.id} className="p-3 flex items-center justify-between">
                        <div>
                          <p className="font-mono font-semibold text-[#121A16]">{po.poNumber}</p>
                          <p className="text-[11px] text-[#6D7D76] capitalize">{po.orderDate} · {po.status}</p>
                        </div>
                        <div className="text-right font-mono tabular-nums">
                          <p className="font-semibold text-[#121A16]">{formatMoney(po.total)}</p>
                          <p className="text-[11px] text-[#047857]">Paid {formatMoney(po.amountPaid)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
