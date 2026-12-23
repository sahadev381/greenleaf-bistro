import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  Minus,
  PackagePlus,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import type { InventoryItem } from '../types';

const DEFAULT_HOTEL_STOCK: Array<{
  sku: string;
  ingredient: string;
  category: 'Minibar' | 'Linen';
  unit: string;
  perRoomPar: number;
  unitCost: number;
  supplier: string;
}> = [
  { sku: 'MB-WTR', ingredient: 'Mineral Water 500ml', category: 'Minibar', unit: 'btl', perRoomPar: 2, unitCost: 22, supplier: 'Local Beverage' },
  { sku: 'MB-COKE', ingredient: 'Cold Drink / Soda Can', category: 'Minibar', unit: 'can', perRoomPar: 2, unitCost: 65, supplier: 'Local Beverage' },
  { sku: 'MB-CHIPS', ingredient: 'Roasted Nuts / Chips Pack', category: 'Minibar', unit: 'pkt', perRoomPar: 2, unitCost: 70, supplier: 'City Wholesale' },
  { sku: 'MB-JUICE', ingredient: 'Real Fruit Juice 200ml', category: 'Minibar', unit: 'pkt', perRoomPar: 1, unitCost: 38, supplier: 'City Wholesale' },
  { sku: 'MB-BEER', ingredient: 'Local Craft Beer 500ml', category: 'Minibar', unit: 'can', perRoomPar: 1, unitCost: 240, supplier: 'Beverage Dist.' },
  { sku: 'LN-BED', ingredient: 'King Bed Sheet (White Cotton)', category: 'Linen', unit: 'pcs', perRoomPar: 3, unitCost: 1450, supplier: 'Linen House Nepal' },
  { sku: 'LN-DUV', ingredient: 'Duvet Cover', category: 'Linen', unit: 'pcs', perRoomPar: 2, unitCost: 2200, supplier: 'Linen House Nepal' },
  { sku: 'LN-PIL', ingredient: 'Pillow Case', category: 'Linen', unit: 'pcs', perRoomPar: 4, unitCost: 280, supplier: 'Linen House Nepal' },
  { sku: 'LN-BTH', ingredient: 'Bath Towel (GSM 550)', category: 'Linen', unit: 'pcs', perRoomPar: 3, unitCost: 650, supplier: 'Linen House Nepal' },
  { sku: 'LN-HND', ingredient: 'Hand Towel', category: 'Linen', unit: 'pcs', perRoomPar: 3, unitCost: 220, supplier: 'Linen House Nepal' },
  { sku: 'LN-MAT', ingredient: 'Bath Mat', category: 'Linen', unit: 'pcs', perRoomPar: 2, unitCost: 350, supplier: 'Linen House Nepal' },
];

export function MinibarLinenPanel() {
  const { inventory, saveInventoryItem, formatMoney, notify } = useRestaurant();
  const { rooms } = useHotel();

  const [catTab, setCatTab] = useState<'all' | 'Minibar' | 'Linen'>('all');
  const [seeding, setSeeding] = useState(false);

  const roomCount = Math.max(1, rooms.length);

  const stockItems = useMemo(
    () =>
      inventory.filter((i) => {
        const isHotel = i.category === 'Minibar' || i.category === 'Linen';
        if (!isHotel) return false;
        return catTab === 'all' || i.category === catTab;
      }),
    [inventory, catTab]
  );

  const lowCount = stockItems.filter((i) => i.onHand <= i.reorderLevel).length;
  const totalValue = stockItems.reduce((s, i) => s + i.onHand * i.unitCost, 0);

  const seedParStock = async () => {
    setSeeding(true);
    try {
      for (const tpl of DEFAULT_HOTEL_STOCK) {
        const existing = inventory.find((i) => i.sku === tpl.sku);
        const parQty = tpl.perRoomPar * roomCount;
        if (!existing) {
          await saveInventoryItem({
            id: `INV_${tpl.sku}`,
            sku: tpl.sku,
            ingredient: tpl.ingredient,
            category: tpl.category,
            unit: tpl.unit,
            onHand: parQty,
            reorderLevel: Math.max(2, Math.round(parQty * 0.35)),
            unitCost: tpl.unitCost,
            supplier: tpl.supplier,
          });
        }
      }
      notify(`Synced standard Minibar & Linen par stock for ${roomCount} rooms.`);
    } finally {
      setSeeding(false);
    }
  };

  const adjustQty = async (item: InventoryItem, delta: number) => {
    const nextQty = Math.max(0, Number((item.onHand + delta).toFixed(2)));
    await saveInventoryItem({ ...item, onHand: nextQty });
  };

  const restockToPar = async (item: InventoryItem) => {
    const tpl = DEFAULT_HOTEL_STOCK.find((d) => d.sku === item.sku);
    const parQty = tpl ? tpl.perRoomPar * roomCount : Math.max(item.reorderLevel * 3, item.onHand + 5);
    await saveInventoryItem({ ...item, onHand: parQty });
    notify(`Restocked ${item.ingredient} to par (${parQty} ${item.unit}).`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5">
          {(['all', 'Minibar', 'Linen'] as const).map((c) => (
            <button
              key={c}
              onClick={() => setCatTab(c)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                catTab === c
                  ? 'bg-[#121A16] text-white border-[#121A16]'
                  : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              {c === 'all' ? 'All Hotel Stock' : c}
            </button>
          ))}
        </div>

        <button
          onClick={() => void seedParStock()}
          disabled={seeding}
          className="h-9 px-3.5 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
        >
          <PackagePlus className="w-3.5 h-3.5" />
          {seeding ? 'Syncing...' : `Seed Par Stock (${roomCount} Rooms)`}
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-3">
          <p className="text-[11px] text-[#6D7D76]">Tracked Items</p>
          <p className="font-mono text-lg font-bold text-[#121A16] tabular-nums">{stockItems.length}</p>
        </div>
        <div className={`border rounded-xl p-3 ${lowCount > 0 ? 'bg-[#FEF2F2] border-[#FECACA]' : 'bg-[#ECFDF5] border-[#A7F3D0]'}`}>
          <p className={`text-[11px] ${lowCount > 0 ? 'text-[#B91C1C]' : 'text-[#047857]'}`}>Low Stock Alerts</p>
          <p className={`font-mono text-lg font-bold tabular-nums ${lowCount > 0 ? 'text-[#B91C1C]' : 'text-[#047857]'}`}>
            {lowCount}
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-3">
          <p className="text-[11px] text-[#6D7D76]">Stock Value</p>
          <p className="font-mono text-lg font-bold text-[#047857] tabular-nums">{formatMoney(totalValue)}</p>
        </div>
      </div>

      {stockItems.length === 0 ? (
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-10 text-center space-y-3">
          <BedDouble className="w-8 h-8 mx-auto text-[#047857]" />
          <p className="text-sm font-semibold text-[#121A16]">No Minibar or Linen Stock Tracked Yet</p>
          <p className="text-xs text-[#6D7D76] max-w-md mx-auto">
            Click &quot;Seed Par Stock&quot; to load standard hotel minibar items and cotton linen inventory scaled to your {roomCount} rooms, saved directly in Cloud Inventory.
          </p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {stockItems.map((item) => {
            const isLow = item.onHand <= item.reorderLevel;
            const tpl = DEFAULT_HOTEL_STOCK.find((d) => d.sku === item.sku);
            const parQty = tpl ? tpl.perRoomPar * roomCount : item.reorderLevel * 3;
            const pct = Math.min(100, Math.round((item.onHand / Math.max(1, parQty)) * 100));
            return (
              <div
                key={item.id}
                className={`bg-white border rounded-xl p-4 space-y-3 ${
                  isLow ? 'border-[#FECACA]' : 'border-[#DCE3DF]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-sm text-[#121A16]">{item.ingredient}</p>
                    <p className="text-[10px] font-mono text-[#6D7D76]">
                      {item.sku} · {item.category} · {formatMoney(item.unitCost)}/{item.unit}
                    </p>
                  </div>
                  {isLow ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[10px] font-semibold">
                      <AlertTriangle className="w-2.5 h-2.5" /> Low
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[10px] font-semibold">
                      OK
                    </span>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs font-mono">
                    <span className="font-bold text-[#121A16]">
                      {item.onHand} {item.unit} on hand
                    </span>
                    <span className="text-[#6D7D76]">Par: {parQty}</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#EFF4F1] overflow-hidden">
                    <div
                      className={`h-full transition-all ${isLow ? 'bg-[#B91C1C]' : 'bg-[#047857]'}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1 border-t border-[#DCE3DF]">
                  <button
                    onClick={() => void adjustQty(item, -1)}
                    className="w-8 h-8 rounded-lg border border-[#DCE3DF] flex items-center justify-center hover:bg-[#FEF2F2] cursor-pointer"
                    aria-label="Decrease stock"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => void adjustQty(item, 1)}
                    className="w-8 h-8 rounded-lg border border-[#DCE3DF] flex items-center justify-center hover:bg-[#ECFDF5] cursor-pointer"
                    aria-label="Increase stock"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => void restockToPar(item)}
                    className="flex-1 h-8 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#047857] hover:text-white transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Restock to Par
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
