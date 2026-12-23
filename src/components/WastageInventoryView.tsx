import { useMemo, useState } from 'react';
import { AlertTriangle, Plus, Scale, Trash2 } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import type { WastageLogEntry } from '../types';

const REASONS: WastageLogEntry['reason'][] = [
  'Spoiled',
  'Overcooked',
  'Spilled',
  'Expired',
  'Staff Meal',
  'Other',
];

export function WastageInventoryView() {
  const { inventory, recipes, orders, wastageLogs, formatMoney, saveWastageLog } = useRestaurant();

  const [tab, setTab] = useState<'wastage' | 'variance'>('wastage');
  const [selectedSku, setSelectedSku] = useState(inventory[0]?.sku || '');
  const [qty, setQty] = useState('1');
  const [reason, setReason] = useState<WastageLogEntry['reason']>('Spoiled');
  const [notes, setNotes] = useState('');
  const [physicalCounts, setPhysicalCounts] = useState<Record<string, string>>({});

  const selectedItem = inventory.find((i) => i.sku === selectedSku) || inventory[0];
  const totalWastageLoss = useMemo(
    () => wastageLogs.reduce((sum, w) => sum + w.totalCost, 0),
    [wastageLogs]
  );

  // Theoretical recipe consumption from non-cancelled orders
  const varianceRows = useMemo(() => {
    const usedBySku = new Map<string, number>();
    const activeOrders = orders.filter((o) => o.status !== 'cancelled');
    for (const order of activeOrders) {
      for (const line of order.items) {
        const lineRecipes = recipes.filter((r) => r.menuSku.toLowerCase() === line.sku.toLowerCase());
        for (const r of lineRecipes) {
          const key = r.ingredientSku.toLowerCase();
          usedBySku.set(key, (usedBySku.get(key) || 0) + r.qtyPerServing * line.qty);
        }
      }
    }
    const wasteBySku = new Map<string, number>();
    for (const w of wastageLogs) {
      const key = w.ingredientSku.toLowerCase();
      wasteBySku.set(key, (wasteBySku.get(key) || 0) + w.qty);
    }

    return inventory.map((item) => {
      const key = item.sku.toLowerCase();
      const theoreticalUsed = Number((usedBySku.get(key) || 0).toFixed(2));
      const loggedWaste = Number((wasteBySku.get(key) || 0).toFixed(2));
      const physicalInput = physicalCounts[item.sku];
      const physical = physicalInput !== undefined && physicalInput !== '' ? Number(physicalInput) : item.onHand;
      const varianceQty = Number((physical - item.onHand).toFixed(2));
      const varianceCost = Number((varianceQty * item.unitCost).toFixed(2));
      return {
        ...item,
        theoreticalUsed,
        loggedWaste,
        physical,
        varianceQty,
        varianceCost,
      };
    });
  }, [inventory, orders, physicalCounts, recipes, wastageLogs]);

  const totalShrinkageCost = varianceRows.reduce((s, r) => s + (r.varianceCost < 0 ? Math.abs(r.varianceCost) : 0), 0);

  const handleLogWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    const numericQty = Math.max(0.01, Number(qty) || 0);
    await saveWastageLog({
      ingredientSku: selectedItem.sku,
      ingredientName: selectedItem.ingredient,
      qty: numericQty,
      unit: selectedItem.unit,
      unitCost: selectedItem.unitCost,
      totalCost: Number((numericQty * selectedItem.unitCost).toFixed(2)),
      reason,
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
            Kitchen Wastage & Stock Variance
          </h1>
          <p className="text-sm text-[#4B5B54]">
            Log spoiled or damaged ingredients (auto-deducts live stock) and compare theoretical vs physical counts.
          </p>
        </div>
        <div className="flex items-center gap-2 bg-white border border-[#DCE3DF] rounded-lg p-1">
          <button
            onClick={() => setTab('wastage')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              tab === 'wastage' ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:text-[#121A16]'
            }`}
          >
            Wastage Log
          </button>
          <button
            onClick={() => setTab('variance')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
              tab === 'variance' ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:text-[#121A16]'
            }`}
          >
            Variance Report
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs font-medium text-[#6D7D76]">Total Wastage Loss</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#B91C1C] tabular-nums">
            {formatMoney(totalWastageLoss)}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs font-medium text-[#6D7D76]">Entries Logged</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#121A16] tabular-nums">
            {wastageLogs.length}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs font-medium text-[#6D7D76]">Physical Count Shrinkage</p>
          <p className="mt-1 font-mono text-2xl font-bold text-[#B45309] tabular-nums">
            {formatMoney(totalShrinkageCost)}
          </p>
        </div>
      </div>

      {tab === 'wastage' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={(e) => void handleLogWastage(e)}
            className="lg:col-span-4 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4"
          >
            <h2 className="font-display text-base font-bold text-[#121A16] flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-[#B91C1C]" />
              Record Wastage / Spoilage
            </h2>

            <div>
              <label className="block text-xs font-medium text-[#4B5B54] mb-1">Ingredient</label>
              <select
                value={selectedItem?.sku || ''}
                onChange={(e) => setSelectedSku(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white focus:outline-none focus:border-[#047857]"
              >
                {inventory.map((i) => (
                  <option key={i.id} value={i.sku}>
                    {i.ingredient} ({i.onHand} {i.unit} on hand)
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#4B5B54] mb-1">
                  Qty ({selectedItem?.unit || 'unit'})
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-mono focus:outline-none focus:border-[#047857]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5B54] mb-1">Reason</label>
                <select
                  value={reason}
                  onChange={(e) => setReason(e.target.value as WastageLogEntry['reason'])}
                  className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white focus:outline-none focus:border-[#047857]"
                >
                  {REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#4B5B54] mb-1">Notes (optional)</label>
              <input
                type="text"
                placeholder="e.g., Power cut overnight in chiller"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
              />
            </div>

            {selectedItem && (
              <p className="text-xs text-[#6D7D76] bg-[#F6F8F7] border border-[#DCE3DF] rounded-lg px-3 py-2">
                Est. loss value:{' '}
                <strong className="font-mono text-[#B91C1C]">
                  {formatMoney((Number(qty) || 0) * selectedItem.unitCost)}
                </strong>
              </p>
            )}

            <button
              type="submit"
              disabled={!selectedItem}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold hover:bg-[#991B1B] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Log & Deduct Stock
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-[#121A16]">Wastage Ledger</h2>
              <span className="text-xs text-[#6D7D76]">{wastageLogs.length} records</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F6F8F7] text-[#4B5B54] uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-2.5">BS Date</th>
                    <th className="px-4 py-2.5">Ingredient</th>
                    <th className="px-4 py-2.5 text-right">Qty</th>
                    <th className="px-4 py-2.5">Reason</th>
                    <th className="px-4 py-2.5 text-right">Loss</th>
                    <th className="px-4 py-2.5">Logged By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {wastageLogs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-[#6D7D76]">
                        No wastage logged yet.
                      </td>
                    </tr>
                  ) : (
                    wastageLogs.map((w) => (
                      <tr key={w.id} className="hover:bg-[#F6F8F7]">
                        <td className="px-4 py-2.5 font-mono text-[#4B5B54]">{w.bsDate}</td>
                        <td className="px-4 py-2.5 font-medium text-[#121A16]">
                          {w.ingredientName}
                          {w.notes && <span className="block text-[10px] text-[#6D7D76]">{w.notes}</span>}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {w.qty} {w.unit}
                        </td>
                        <td className="px-4 py-2.5 text-[#B45309] font-medium">{w.reason}</td>
                        <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#B91C1C] tabular-nums">
                          {formatMoney(w.totalCost)}
                        </td>
                        <td className="px-4 py-2.5 text-[#6D7D76]">{w.loggedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DCE3DF] flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#121A16] flex items-center gap-2">
              <Scale className="w-4 h-4 text-[#047857]" />
              Theoretical Recipe Usage vs Physical Closing Count
            </h2>
            <span className="text-[11px] text-[#6D7D76]">
              Enter physical shelf count to spot leakage/pilferage immediately
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F6F8F7] text-[#4B5B54] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-2.5">Ingredient</th>
                  <th className="px-4 py-2.5 text-right">Recipe Used</th>
                  <th className="px-4 py-2.5 text-right">Logged Waste</th>
                  <th className="px-4 py-2.5 text-right">System On-Hand</th>
                  <th className="px-4 py-2.5 text-right">Physical Count</th>
                  <th className="px-4 py-2.5 text-right">Variance</th>
                  <th className="px-4 py-2.5 text-right">Value Impact</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {varianceRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-[#121A16]">{row.ingredient}</p>
                      <p className="text-[10px] font-mono text-[#6D7D76]">{row.sku}</p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#4B5B54]">
                      {row.theoreticalUsed} {row.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#B45309]">
                      {row.loggedWaste} {row.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums font-medium">
                      {row.onHand} {row.unit}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <input
                        type="number"
                        step="0.01"
                        placeholder={String(row.onHand)}
                        value={physicalCounts[row.sku] ?? ''}
                        onChange={(e) =>
                          setPhysicalCounts((prev) => ({ ...prev, [row.sku]: e.target.value }))
                        }
                        className="w-24 px-2 py-1 text-right rounded border border-[#DCE3DF] font-mono text-xs focus:outline-none focus:border-[#047857]"
                      />
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                        row.varianceQty < 0
                          ? 'text-[#B91C1C]'
                          : row.varianceQty > 0
                            ? 'text-[#047857]'
                            : 'text-[#6D7D76]'
                      }`}
                    >
                      {row.varianceQty > 0 ? '+' : ''}
                      {row.varianceQty} {row.unit}
                    </td>
                    <td
                      className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${
                        row.varianceCost < 0 ? 'text-[#B91C1C]' : 'text-[#4B5B54]'
                      }`}
                    >
                      {row.varianceCost < 0 ? (
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          {formatMoney(row.varianceCost)}
                        </span>
                      ) : (
                        formatMoney(row.varianceCost)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
