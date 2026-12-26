import { useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CalendarClock,
  GitMerge,
  Grid,
  Move,
  Scissors,
  Users,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { ReservationsWaitlistPanel } from './ReservationsWaitlistPanel';
import type { DiningTable, TableZone } from '../types';
import { TABLE_ZONES } from '../types';

export function FloorMapView() {
  const {
    tables,
    orders,
    formatMoney,
    saveTablePosition,
    transferTableOrder,
    mergeTableOrders,
    splitOrderByItems,
  } = useRestaurant();

  const canvasRef = useRef<HTMLDivElement>(null);
  const [floorTab, setFloorTab] = useState<'map' | 'reservations'>('map');
  const [zoneFilter, setZoneFilter] = useState<TableZone | 'All'>('All');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [targetTableId, setTargetTableId] = useState<string>('');
  const [splitIndices, setSplitIndices] = useState<number[]>([]);
  const [splitTableNum, setSplitTableNum] = useState<string>('');
  const [dragging, setDragging] = useState<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const visibleTables = useMemo(
    () =>
      tables
        .filter((t) => zoneFilter === 'All' || t.zone === zoneFilter)
        .sort((a, b) => a.number - b.number),
    [tables, zoneFilter]
  );

  const getDefaultPos = (idx: number) => ({
    x: 24 + (idx % 4) * 185,
    y: 24 + Math.floor(idx / 4) * 135,
  });

  const getActiveOrderForTable = (table: DiningTable) =>
    orders.find(
      (o) =>
        o.status !== 'cancelled' &&
        o.paymentStatus === 'unpaid' &&
        (o.id === table.activeOrderId || o.tableNumber === table.number)
    );

  const selectedTable = tables.find((t) => t.id === selectedTableId) || null;
  const selectedOrder = selectedTable ? getActiveOrderForTable(selectedTable) : undefined;
  const otherTables = tables.filter((t) => t.id !== selectedTableId).sort((a, b) => a.number - b.number);

  const handlePointerDown = (e: React.PointerEvent, table: DiningTable, idx: number) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const fallback = getDefaultPos(idx);
    const origX = table.floorX ?? fallback.x;
    const origY = table.floorY ?? fallback.y;
    setDragging({
      id: table.id,
      startX: e.clientX,
      startY: e.clientY,
      origX,
      origY,
      curX: origX,
      curY: origY,
      moved: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || !canvasRef.current) return;
    const dx = e.clientX - dragging.startX;
    const dy = e.clientY - dragging.startY;
    const rect = canvasRef.current.getBoundingClientRect();
    const maxW = Math.max(200, rect.width - 156);
    const maxH = Math.max(200, rect.height - 108);
    const curX = Math.max(8, Math.min(maxW, dragging.origX + dx));
    const curY = Math.max(8, Math.min(maxH, dragging.origY + dy));
    setDragging((prev) =>
      prev ? { ...prev, curX, curY, moved: prev.moved || Math.abs(dx) > 4 || Math.abs(dy) > 4 } : null
    );
  };

  const handlePointerUp = (table: DiningTable) => {
    if (!dragging) return;
    const { moved, curX, curY } = dragging;
    setDragging(null);
    if (moved) {
      void saveTablePosition(table, curX, curY);
    } else {
      setSelectedTableId(table.id);
      setSplitIndices([]);
      setTargetTableId('');
      setSplitTableNum('');
    }
  };

  const resetGridLayout = () => {
    visibleTables.forEach((t, idx) => {
      const p = getDefaultPos(idx);
      void saveTablePosition(t, p.x, p.y);
    });
  };

  const toggleSplitItem = (idx: number) => {
    setSplitIndices((prev) => (prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]));
  };

  const handleTransfer = async () => {
    const dest = tables.find((t) => t.id === targetTableId);
    if (!selectedTable || !dest) return;
    await transferTableOrder(selectedTable, dest);
    setSelectedTableId(dest.id);
    setTargetTableId('');
  };

  const handleMerge = async () => {
    const dest = tables.find((t) => t.id === targetTableId);
    if (!selectedTable || !dest) return;
    await mergeTableOrders(selectedTable, dest);
    setSelectedTableId(dest.id);
    setTargetTableId('');
  };

  const handleSplit = async () => {
    if (!selectedOrder || splitIndices.length === 0) return;
    const destNum = splitTableNum ? Number(splitTableNum) : undefined;
    const created = await splitOrderByItems(selectedOrder, splitIndices, destNum);
    if (created) {
      setSplitIndices([]);
      setSplitTableNum('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#121A16]">
            {floorTab === 'map' ? 'Visual Table Floor Map' : 'Reservations & Waitlist Board'}
          </h1>
          <p className="text-sm text-[#4B5B54]">
            {floorTab === 'map'
              ? 'Drag tables to match your dining room. Click any table to transfer, merge, or split its bill.'
              : 'Manage table bookings, walk-in waitlist, table assignments, and 1-click WhatsApp ready alerts.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-white border border-[#DCE3DF] p-1 rounded-xl">
            <button
              onClick={() => setFloorTab('map')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                floorTab === 'map' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              Floor Map
            </button>
            <button
              onClick={() => setFloorTab('reservations')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                floorTab === 'reservations' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              Reservations &amp; Waitlist
            </button>
          </div>
          {floorTab === 'map' && (
            <button
              onClick={resetGridLayout}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Grid className="w-3.5 h-3.5 text-[#047857]" />
              Auto Arrange
            </button>
          )}
        </div>
      </div>

      {floorTab === 'reservations' ? (
        <ReservationsWaitlistPanel />
      ) : (
        <>

      {/* Zone Tabs & Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#DCE3DF] rounded-xl p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...TABLE_ZONES] as Array<TableZone | 'All'>).map((z) => (
            <button
              key={z}
              onClick={() => setZoneFilter(z)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                zoneFilter === z
                  ? 'bg-[#047857] text-white'
                  : 'text-[#4B5B54] hover:bg-[#F6F8F7] hover:text-[#121A16]'
              }`}
            >
              {z}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-4 text-[11px] font-medium text-[#4B5B54]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#ECFDF5] border border-[#047857]" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#FEF3C7] border border-[#B45309]" />
            Occupied
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#E0E7FF] border border-[#3730A3]" />
            Reserved
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Interactive Floor Canvas */}
        <div className={selectedTable ? 'xl:col-span-8' : 'xl:col-span-12'}>
          <div
            ref={canvasRef}
            className="relative w-full min-h-[520px] bg-white border border-[#DCE3DF] rounded-xl overflow-hidden select-none touch-none"
            style={{
              backgroundImage: 'radial-gradient(#DCE3DF 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }}
          >
            {visibleTables.map((table, idx) => {
              const fallback = getDefaultPos(idx);
              const isDraggingThis = dragging?.id === table.id;
              const x = isDraggingThis ? dragging.curX : (table.floorX ?? fallback.x);
              const y = isDraggingThis ? dragging.curY : (table.floorY ?? fallback.y);
              const activeOrder = getActiveOrderForTable(table);
              const isOccupied = table.status === 'occupied' || Boolean(activeOrder);
              const isSelected = selectedTableId === table.id;

              const colorClass = isOccupied
                ? 'bg-[#FFFBEB] border-[#D97706]'
                : table.status === 'reserved'
                  ? 'bg-[#EEF2FF] border-[#4F46E5]'
                  : 'bg-[#ECFDF5] border-[#047857]';

              return (
                <div
                  key={table.id}
                  onPointerDown={(e) => handlePointerDown(e, table, idx)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={() => handlePointerUp(table)}
                  style={{ left: `${x}px`, top: `${y}px` }}
                  className={`absolute w-[152px] rounded-xl border p-3 cursor-grab active:cursor-grabbing transition-shadow ${colorClass} ${
                    isSelected ? 'ring-2 ring-[#121A16] shadow-md z-20' : 'hover:shadow-sm z-10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div>
                      <p className="font-mono text-sm font-bold text-[#121A16]">T{table.number}</p>
                      <p className="text-[11px] font-medium text-[#4B5B54] truncate max-w-[96px]">
                        {table.label}
                      </p>
                    </div>
                    <Move className="w-3.5 h-3.5 text-[#6D7D76] shrink-0" />
                  </div>

                  <div className="mt-2 pt-2 border-t border-black/10 flex items-center justify-between text-[11px]">
                    <span className="inline-flex items-center gap-1 text-[#4B5B54]">
                      <Users className="w-3 h-3" />
                      {table.seats}
                    </span>
                    {activeOrder ? (
                      <span className="font-mono font-bold text-[#B45309] tabular-nums">
                        {formatMoney(activeOrder.total)}
                      </span>
                    ) : (
                      <span className="capitalize font-medium text-[#047857]">
                        {table.status}
                      </span>
                    )}
                  </div>
                  {activeOrder && (
                    <p className="mt-1 text-[10px] font-mono text-[#6D7D76] truncate">
                      #{activeOrder.orderNumber} · {activeOrder.items.reduce((s, i) => s + i.qty, 0)} items
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Table Action Drawer */}
        {selectedTable && (
          <div className="xl:col-span-4 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-5">
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#DCE3DF]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#121A16]">
                  Table {selectedTable.number} — {selectedTable.label}
                </h2>
                <p className="text-xs text-[#6D7D76]">
                  {selectedTable.zone} · {selectedTable.seats} seats · {selectedTable.status}
                </p>
              </div>
              <button
                onClick={() => setSelectedTableId(null)}
                className="p-1 text-[#6D7D76] hover:text-[#121A16] cursor-pointer"
                aria-label="Close panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!selectedOrder ? (
              <p className="text-sm text-[#4B5B54] bg-[#F6F8F7] border border-[#DCE3DF] rounded-lg p-4">
                No active unpaid order on this table. Place an order in POS to enable transfer, merge, or bill split.
              </p>
            ) : (
              <>
                <div className="bg-[#F6F8F7] border border-[#DCE3DF] rounded-lg p-3.5 text-xs space-y-1">
                  <div className="flex justify-between font-semibold text-[#121A16]">
                    <span>Active Check #{selectedOrder.orderNumber}</span>
                    <span className="font-mono tabular-nums">{formatMoney(selectedOrder.total)}</span>
                  </div>
                  <p className="text-[#6D7D76]">
                    {selectedOrder.customerName || 'Walk-in Guest'} · {selectedOrder.items.length} line(s)
                  </p>
                </div>

                {/* Transfer / Merge Controls */}
                <div className="space-y-2.5">
                  <label className="text-xs font-semibold text-[#121A16] block">
                    Transfer or Merge to Another Table
                  </label>
                  <select
                    value={targetTableId}
                    onChange={(e) => setTargetTableId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs bg-white focus:outline-none focus:border-[#047857]"
                  >
                    <option value="">Choose destination table…</option>
                    {otherTables.map((t) => {
                      const hasOrd = Boolean(getActiveOrderForTable(t));
                      return (
                        <option key={t.id} value={t.id}>
                          Table {t.number} ({t.zone}) — {hasOrd ? 'Occupied (can merge)' : 'Free (transfer)'}
                        </option>
                      );
                    })}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => void handleTransfer()}
                      disabled={!targetTableId}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#F6F8F7] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 text-[#047857]" />
                      Transfer
                    </button>
                    <button
                      onClick={() => void handleMerge()}
                      disabled={!targetTableId}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#F6F8F7] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                    >
                      <GitMerge className="w-3.5 h-3.5 text-[#B45309]" />
                      Merge Bills
                    </button>
                  </div>
                </div>

                {/* Split Bill by Item */}
                <div className="pt-3 border-t border-[#DCE3DF] space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-[#121A16]">
                      Split Bill by Item
                    </label>
                    <span className="text-[11px] font-mono text-[#6D7D76]">
                      {splitIndices.length} selected
                    </span>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
                    {selectedOrder.items.map((item, idx) => (
                      <label
                        key={`${item.sku}-${idx}`}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs hover:bg-[#F6F8F7] cursor-pointer"
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            checked={splitIndices.includes(idx)}
                            onChange={() => toggleSplitItem(idx)}
                            className="accent-[#047857]"
                          />
                          <span className="truncate text-[#121A16]">
                            {item.qty}× {item.name}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-[#4B5B54] shrink-0">
                          {formatMoney(item.price * item.qty)}
                        </span>
                      </label>
                    ))}
                  </div>
                  <input
                    type="number"
                    min="1"
                    placeholder="Optional new table # (leave blank for same)"
                    value={splitTableNum}
                    onChange={(e) => setSplitTableNum(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#DCE3DF] text-xs focus:outline-none focus:border-[#047857]"
                  />
                  <button
                    onClick={() => void handleSplit()}
                    disabled={splitIndices.length === 0 || splitIndices.length >= selectedOrder.items.length}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] disabled:opacity-40 cursor-pointer"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    Create Split Check
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
        </>
      )}
    </div>
  );
}
