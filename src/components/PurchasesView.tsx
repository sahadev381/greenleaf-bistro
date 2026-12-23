import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  PackageCheck,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import type { PurchaseLineItem, PurchaseOrder } from '../types';

export function PurchasesView() {
  const {
    purchases,
    suppliers,
    inventory,
    settings,
    isAdmin,
    formatMoney,
    savePurchaseOrder,
    receivePurchaseOrder,
    recordPurchasePayment,
    cancelPurchaseOrder,
    deletePurchaseOrder,
    notify,
  } = useRestaurant();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ordered' | 'received' | 'cancelled'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [detailPo, setDetailPo] = useState<PurchaseOrder | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'cash' | 'card' | 'bank'>('bank');

  // New PO form state
  const [supplierId, setSupplierId] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().slice(0, 10));
  const [expectedDate, setExpectedDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<PurchaseLineItem[]>([
    { sku: '', ingredient: '', unit: 'pcs', qty: 1, unitCost: 0, taxRate: 0 },
  ]);

  const poPrefix = settings.poPrefix || 'PO-';

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return purchases.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.poNumber.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        p.items.some((i) => i.ingredient.toLowerCase().includes(q))
      );
    });
  }, [purchases, query, statusFilter]);

  const summary = useMemo(() => {
    const active = purchases.filter((p) => p.status !== 'cancelled');
    const total = active.reduce((s, p) => s + p.total, 0);
    const paid = active.reduce((s, p) => s + p.amountPaid, 0);
    const pending = active.filter((p) => p.status === 'ordered' || p.status === 'draft').length;
    return { total, paid, due: Math.max(0, total - paid), pending };
  }, [purchases]);

  const openNewPo = () => {
    setSupplierId(suppliers[0]?.id || '');
    setOrderDate(new Date().toISOString().slice(0, 10));
    setExpectedDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    const firstInv = inventory[0];
    setLines([
      firstInv
        ? { sku: firstInv.sku, ingredient: firstInv.ingredient, unit: firstInv.unit, qty: 10, unitCost: firstInv.unitCost, taxRate: 0 }
        : { sku: 'INV-CUSTOM', ingredient: '', unit: 'pcs', qty: 1, unitCost: 0, taxRate: 0 },
    ]);
    setModalOpen(true);
  };

  const updateLine = (idx: number, patch: Partial<PurchaseLineItem>) => {
    setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  };

  const pickInventoryForLine = (idx: number, sku: string) => {
    const match = inventory.find((inv) => inv.sku === sku);
    if (!match) {
      updateLine(idx, { sku });
      return;
    }
    updateLine(idx, {
      sku: match.sku,
      ingredient: match.ingredient,
      unit: match.unit,
      unitCost: match.unitCost,
    });
  };

  const formSubtotal = lines.reduce((s, l) => s + l.qty * l.unitCost, 0);
  const formTax = lines.reduce((s, l) => s + l.qty * l.unitCost * l.taxRate, 0);
  const formTotal = formSubtotal + formTax;

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const supplier = suppliers.find((s) => s.id === supplierId);
    if (!supplier) {
      notify('Select a supplier first.', 'amber');
      return;
    }
    const cleanItems = lines.filter((l) => l.ingredient.trim() && l.qty > 0);
    if (cleanItems.length === 0) {
      notify('Add at least one item line.', 'amber');
      return;
    }
    const nextNum = 1001 + purchases.length;
    await savePurchaseOrder({
      poNumber: `${poPrefix}${nextNum}`,
      supplierId: supplier.id,
      supplierName: supplier.name,
      orderDate,
      expectedDate,
      items: cleanItems,
      subtotal: Number(formSubtotal.toFixed(2)),
      taxAmount: Number(formTax.toFixed(2)),
      total: Number(formTotal.toFixed(2)),
      amountPaid: 0,
      paymentMethod: 'unpaid',
      paymentStatus: 'unpaid',
      status: 'ordered',
      notes: notes.trim(),
    });
    setModalOpen(false);
  };

  const handleLogPayment = async (po: PurchaseOrder) => {
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('Enter a valid payment amount.', 'amber');
      return;
    }
    await recordPurchasePayment(po, amt, payMethod);
    const nextPaid = Math.min(po.total, Number((po.amountPaid + amt).toFixed(2)));
    setDetailPo({
      ...po,
      amountPaid: nextPaid,
      paymentMethod: payMethod,
      paymentStatus: nextPaid >= po.total ? 'paid' : 'partial',
    });
    setPayAmount('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Purchases &amp; Receiving (PO)</h2>
          <p className="text-sm text-[#4B5B54]">
            Create supplier purchase orders. Receiving automatically restocks inventory and posts an expense entry.
          </p>
        </div>

        <button
          onClick={openNewPo}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Purchase Order
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Purchases', value: formatMoney(summary.total) },
          { label: 'Paid to Suppliers', value: formatMoney(summary.paid), accent: 'emerald' },
          { label: 'Balance Payable', value: formatMoney(summary.due), accent: summary.due > 0 ? 'amber' : undefined },
          { label: 'Awaiting Delivery', value: String(summary.pending) },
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

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search PO #, supplier, ingredient..."
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-white border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
          />
        </div>
        <div className="flex items-center gap-1.5">
          {(['all', 'ordered', 'received', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#047857] text-white'
                  : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* PO Table */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">PO #</th>
                <th className="text-left px-4 py-3 font-medium">Supplier</th>
                <th className="text-left px-4 py-3 font-medium">Order Date</th>
                <th className="text-left px-4 py-3 font-medium">Items</th>
                <th className="text-left px-4 py-3 font-medium">Status</th>
                <th className="text-left px-4 py-3 font-medium">Payment</th>
                <th className="text-right px-4 py-3 font-medium">Total</th>
                <th className="text-right px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-[#6D7D76]">
                    No purchase orders yet. Click &ldquo;New Purchase Order&rdquo; to restock ingredients.
                  </td>
                </tr>
              ) : (
                filtered.map((po) => (
                  <tr key={po.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-3 font-mono font-semibold text-[#121A16]">{po.poNumber}</td>
                    <td className="px-4 py-3 text-[#121A16]">{po.supplierName}</td>
                    <td className="px-4 py-3 font-mono text-[#4B5B54] tabular-nums">{po.orderDate}</td>
                    <td className="px-4 py-3 text-[#4B5B54]">{po.items.length} line(s)</td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium capitalize ${
                          po.status === 'received'
                            ? 'text-[#047857]'
                            : po.status === 'cancelled'
                              ? 'text-[#B91C1C]'
                              : 'text-[#B45309]'
                        }`}
                      >
                        {po.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`font-medium capitalize ${
                          po.paymentStatus === 'paid'
                            ? 'text-[#047857]'
                            : po.paymentStatus === 'partial'
                              ? 'text-[#B45309]'
                              : 'text-[#6D7D76]'
                        }`}
                      >
                        {po.paymentStatus}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold text-[#121A16] tabular-nums">
                      {formatMoney(po.total)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                      {po.status === 'ordered' && (
                        <button
                          onClick={() => void receivePurchaseOrder(po, true)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#047857] text-white text-[11px] font-medium hover:bg-[#065F46] cursor-pointer"
                        >
                          <PackageCheck className="w-3 h-3" />
                          Receive
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setDetailPo(po);
                          setPayAmount(String(Math.max(0, Number((po.total - po.amountPaid).toFixed(2)))));
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-medium text-[#121A16] hover:border-[#047857] cursor-pointer"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create PO Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreatePo}
            className="bg-white border border-[#DCE3DF] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#121A16]">New Purchase Order</h3>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#4B5B54] cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Supplier</label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    required
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  >
                    {suppliers.length === 0 && <option value="">Add a supplier first</option>}
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.paymentTerms})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Order Date</label>
                  <input
                    type="date"
                    value={orderDate}
                    onChange={(e) => setOrderDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Expected Delivery</label>
                  <input
                    type="date"
                    value={expectedDate}
                    onChange={(e) => setExpectedDate(e.target.value)}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#121A16]">Item Lines</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        { sku: '', ingredient: '', unit: 'pcs', qty: 1, unitCost: 0, taxRate: 0 },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[#047857] font-medium cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Line
                  </button>
                </div>

                {lines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF]">
                    <div className="col-span-5">
                      <select
                        value={line.sku}
                        onChange={(e) => pickInventoryForLine(idx, e.target.value)}
                        className="w-full h-8 px-2 rounded bg-white border border-[#DCE3DF] text-xs"
                      >
                        <option value="">Custom item...</option>
                        {inventory.map((inv) => (
                          <option key={inv.id} value={inv.sku}>
                            {inv.ingredient} ({inv.sku})
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={line.ingredient}
                        onChange={(e) => updateLine(idx, { ingredient: e.target.value })}
                        placeholder="Ingredient name"
                        className="w-full h-7 mt-1 px-2 rounded bg-white border border-[#DCE3DF] text-[11px]"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-[#6D7D76]">Qty ({line.unit})</label>
                      <input
                        type="number"
                        min={0.01}
                        step="0.01"
                        value={line.qty}
                        onChange={(e) => updateLine(idx, { qty: Number(e.target.value) })}
                        className="w-full h-8 px-2 rounded bg-white border border-[#DCE3DF] font-mono tabular-nums"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-[#6D7D76]">Unit Cost</label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={line.unitCost}
                        onChange={(e) => updateLine(idx, { unitCost: Number(e.target.value) })}
                        className="w-full h-8 px-2 rounded bg-white border border-[#DCE3DF] font-mono tabular-nums"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-[10px] text-[#6D7D76]">Tax %</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step="0.5"
                        value={Number((line.taxRate * 100).toFixed(1))}
                        onChange={(e) => updateLine(idx, { taxRate: Number(e.target.value) / 100 })}
                        className="w-full h-8 px-2 rounded bg-white border border-[#DCE3DF] font-mono tabular-nums"
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1 text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Notes / Delivery Instructions</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional reference or dock delivery note"
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>

              <div className="pt-3 border-t border-[#DCE3DF] space-y-1 font-mono tabular-nums text-right">
                <p className="text-[#4B5B54]">Subtotal: {formatMoney(formSubtotal)}</p>
                <p className="text-[#4B5B54]">Tax: {formatMoney(formTax)}</p>
                <p className="text-sm font-bold text-[#121A16]">Total PO: {formatMoney(formTotal)}</p>
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#DCE3DF] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 h-9 rounded-lg border border-[#DCE3DF] text-xs font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 h-9 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
              >
                Create Purchase Order
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PO Detail & Payment Drawer */}
      {detailPo && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="flex-1 bg-[#121A16]/35" onClick={() => setDetailPo(null)} />
          <div className="w-full max-w-md bg-white h-full border-l border-[#DCE3DF] flex flex-col">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between print:hidden">
              <span className="font-display font-bold text-[#121A16]">{detailPo.poNumber}</span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#DCE3DF] text-xs font-medium cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print
                </button>
                <button onClick={() => setDetailPo(null)} className="p-1 text-[#4B5B54] cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="space-y-1">
                <p className="text-[#6D7D76]">Supplier</p>
                <p className="font-display text-lg font-bold text-[#121A16]">{detailPo.supplierName}</p>
                <p className="font-mono text-[#4B5B54]">
                  Ordered {detailPo.orderDate} · Expected {detailPo.expectedDate}
                </p>
              </div>

              <div className="border-y border-[#DCE3DF] py-3 space-y-2">
                {detailPo.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between gap-2">
                    <div>
                      <p className="font-medium text-[#121A16]">{item.ingredient}</p>
                      <p className="text-[11px] font-mono text-[#6D7D76]">
                        {item.qty} {item.unit} × {formatMoney(item.unitCost)}
                      </p>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-[#121A16]">
                      {formatMoney(item.qty * item.unitCost)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="space-y-1 font-mono tabular-nums">
                <div className="flex justify-between text-[#4B5B54]">
                  <span className="font-sans">Subtotal</span>
                  <span>{formatMoney(detailPo.subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#4B5B54]">
                  <span className="font-sans">Tax</span>
                  <span>{formatMoney(detailPo.taxAmount)}</span>
                </div>
                <div className="flex justify-between font-bold text-[#121A16] text-sm pt-2 border-t border-[#DCE3DF]">
                  <span className="font-sans">Total</span>
                  <span>{formatMoney(detailPo.total)}</span>
                </div>
                <div className="flex justify-between text-[#047857]">
                  <span className="font-sans">Paid</span>
                  <span>{formatMoney(detailPo.amountPaid)}</span>
                </div>
                <div className="flex justify-between text-[#B45309] font-semibold">
                  <span className="font-sans">Balance Due</span>
                  <span>{formatMoney(Math.max(0, detailPo.total - detailPo.amountPaid))}</span>
                </div>
              </div>

              {detailPo.paymentStatus !== 'paid' && detailPo.status !== 'cancelled' && (
                <div className="p-4 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF] space-y-2.5 print:hidden">
                  <p className="font-semibold text-[#121A16]">Record Supplier Payment</p>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      placeholder="Amount"
                      className="h-9 px-2.5 rounded-lg bg-white border border-[#DCE3DF] font-mono tabular-nums"
                    />
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value as typeof payMethod)}
                      className="h-9 px-2.5 rounded-lg bg-white border border-[#DCE3DF]"
                    >
                      <option value="bank">Bank Transfer</option>
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                    </select>
                  </div>
                  <button
                    onClick={() => void handleLogPayment(detailPo)}
                    className="w-full h-9 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
                  >
                    Save Payment
                  </button>
                </div>
              )}
            </div>

            <div className="p-4 border-t border-[#DCE3DF] space-y-2 print:hidden">
              {detailPo.status === 'ordered' && (
                <button
                  onClick={() => {
                    void receivePurchaseOrder(detailPo, true);
                    setDetailPo({ ...detailPo, status: 'received' });
                  }}
                  className="w-full h-10 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Mark Received &amp; Restock Inventory
                </button>
              )}
              <div className="flex gap-2">
                {detailPo.status === 'ordered' && (
                  <button
                    onClick={() => {
                      void cancelPurchaseOrder(detailPo);
                      setDetailPo({ ...detailPo, status: 'cancelled' });
                    }}
                    className="flex-1 h-9 rounded-lg border border-[#FECACA] text-[#B91C1C] text-xs font-medium hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    Cancel PO
                  </button>
                )}
                {isAdmin && (
                  <button
                    onClick={() => {
                      void deletePurchaseOrder(detailPo.id);
                      setDetailPo(null);
                    }}
                    className="flex-1 h-9 rounded-lg border border-[#DCE3DF] text-[#4B5B54] text-xs font-medium hover:bg-[#F6F8F7] cursor-pointer"
                  >
                    Delete PO
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
