import { useMemo, useState } from 'react';
import { ArrowLeftRight, Building2, Plus, Trash2 } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';

export function BranchesView() {
  const {
    branches,
    orders,
    inventory,
    stockTransfers,
    activeBranchId,
    setActiveBranchId,
    formatMoney,
    saveBranch,
    deleteBranch,
    saveStockTransfer,
  } = useRestaurant();

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');

  const [fromBranch, setFromBranch] = useState(branches[0]?.name || 'Jhamsikhel Flagship');
  const [toBranch, setToBranch] = useState(branches[1]?.name || 'Lazimpat Express');
  const [sku, setSku] = useState(inventory[0]?.sku || '');
  const [qty, setQty] = useState('1');
  const [notes, setNotes] = useState('');

  const branchSales = useMemo(() => {
    const map = new Map<string, { orders: number; revenue: number }>();
    for (const o of orders) {
      if (o.status === 'cancelled') continue;
      const key = o.branchId || branches[0]?.id || 'BR_MAIN';
      const cur = map.get(key) || { orders: 0, revenue: 0 };
      map.set(key, { orders: cur.orders + 1, revenue: cur.revenue + o.total });
    }
    return map;
  }, [branches, orders]);

  const handleAddBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    await saveBranch({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      active: true,
    });
    setCode('');
    setName('');
    setAddress('');
    setPhone('');
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    const item = inventory.find((i) => i.sku === sku) || inventory[0];
    if (!item || fromBranch === toBranch) return;
    await saveStockTransfer({
      fromBranch,
      toBranch,
      ingredientSku: item.sku,
      ingredientName: item.ingredient,
      qty: Math.max(0.01, Number(qty) || 1),
      unit: item.unit,
      notes: notes.trim() || undefined,
    });
    setQty('1');
    setNotes('');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#121A16]">
            Multi-Branch Management
          </h1>
          <p className="text-sm text-[#4B5B54]">
            Compare combined vs per-branch sales across outlets (e.g., Jhamsikhel, Lazimpat, Pokhara) and transfer stock.
          </p>
        </div>
        <button
          onClick={() => setActiveBranchId('all')}
          className={`px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap cursor-pointer ${
            activeBranchId === 'all'
              ? 'bg-[#047857] text-white border-[#047857]'
              : 'bg-white text-[#121A16] border-[#DCE3DF]'
          }`}
        >
          View Combined P&L (All Branches)
        </button>
      </div>

      {/* Branch Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {branches.map((br) => {
          const stats = branchSales.get(br.id) || { orders: 0, revenue: 0 };
          const isActiveScope = activeBranchId === br.id;
          return (
            <div
              key={br.id}
              className={`bg-white border rounded-xl p-4 space-y-3 ${
                isActiveScope ? 'border-[#047857] ring-1 ring-[#047857]' : 'border-[#DCE3DF]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[10px] font-bold uppercase text-[#047857]">
                    {br.code}
                  </span>
                  <h2 className="font-display text-base font-bold text-[#121A16]">{br.name}</h2>
                  <p className="text-xs text-[#6D7D76]">{br.address || 'Nepal'}</p>
                </div>
                <button
                  onClick={() => void deleteBranch(br.id)}
                  className="p-1 text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                  aria-label="Remove branch"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="pt-2 border-t border-[#DCE3DF] flex items-center justify-between text-xs">
                <span className="text-[#4B5B54]">{stats.orders} orders</span>
                <span className="font-mono font-bold text-[#121A16] tabular-nums">
                  {formatMoney(stats.revenue)}
                </span>
              </div>
              <button
                onClick={() => setActiveBranchId(isActiveScope ? 'all' : br.id)}
                className={`w-full py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  isActiveScope
                    ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                    : 'border-[#DCE3DF] text-[#4B5B54] hover:text-[#121A16]'
                }`}
              >
                {isActiveScope ? 'Active Scope (Click for All)' : 'Focus This Branch'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Add Branch */}
        <form
          onSubmit={(e) => void handleAddBranch(e)}
          className="lg:col-span-5 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3"
        >
          <h2 className="font-display text-sm font-bold text-[#121A16] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#047857]" />
            Add Outlet / Branch
          </h2>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              required
              placeholder="Code (e.g. BKT)"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-mono uppercase"
            />
            <input
              type="text"
              required
              placeholder="Branch name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="col-span-2 px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs"
            />
          </div>
          <input
            type="text"
            placeholder="Street / City address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs"
          />
          <input
            type="text"
            placeholder="Branch phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-mono"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Save Branch
          </button>
        </form>

        {/* Stock Transfer */}
        <form
          onSubmit={(e) => void handleTransfer(e)}
          className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3"
        >
          <h2 className="font-display text-sm font-bold text-[#121A16] flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-[#047857]" />
            Inter-Branch Stock Transfer
          </h2>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={fromBranch}
              onChange={(e) => setFromBranch(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.name}>
                  From: {b.name}
                </option>
              ))}
            </select>
            <select
              value={toBranch}
              onChange={(e) => setToBranch(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.name}>
                  To: {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <select
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              className="col-span-2 px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white"
            >
              {inventory.map((i) => (
                <option key={i.id} value={i.sku}>
                  {i.ingredient} ({i.unit})
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-mono"
            />
          </div>
          <input
            type="text"
            placeholder="Dispatch note / driver name"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs"
          />
          <button
            type="submit"
            disabled={fromBranch === toBranch}
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#121A16] text-white text-xs font-semibold hover:bg-[#23302A] disabled:opacity-40 cursor-pointer"
          >
            Record Transfer Slip
          </button>
        </form>
      </div>

      {/* Transfer Log */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="px-5 py-3 border-b border-[#DCE3DF] text-xs font-bold text-[#121A16]">
          Recent Stock Transfers ({stockTransfers.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F6F8F7] text-[#4B5B54] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-2.5">BS Date</th>
                <th className="px-4 py-2.5">Item</th>
                <th className="px-4 py-2.5 text-right">Qty</th>
                <th className="px-4 py-2.5">From → To</th>
                <th className="px-4 py-2.5">By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {stockTransfers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-[#6D7D76]">
                    No branch stock transfers recorded yet.
                  </td>
                </tr>
              ) : (
                stockTransfers.map((tr) => (
                  <tr key={tr.id}>
                    <td className="px-4 py-2.5 font-mono text-[#4B5B54]">{tr.bsDate}</td>
                    <td className="px-4 py-2.5 font-medium text-[#121A16]">{tr.ingredientName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                      {tr.qty} {tr.unit}
                    </td>
                    <td className="px-4 py-2.5 text-[#4B5B54]">
                      {tr.fromBranch} → <strong className="text-[#047857]">{tr.toBranch}</strong>
                    </td>
                    <td className="px-4 py-2.5 text-[#6D7D76]">{tr.transferredBy}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
