import { useMemo, useState } from 'react';
import { Printer, Split, Users, X } from 'lucide-react';
import type { CartItem } from '../types';

interface PosBillSplitterModalProps {
  items: CartItem[];
  total: number;
  vatAmount: number;
  formatMoney: (n: number) => string;
  onClose: () => void;
}

export function PosBillSplitterModal({
  items,
  total,
  vatAmount,
  formatMoney,
  onClose,
}: PosBillSplitterModalProps) {
  const [mode, setMode] = useState<'equal' | 'by_item'>('equal');
  const [ways, setWays] = useState(2);
  const [guestCount, setGuestCount] = useState(2);
  // Map line index -> guest index (0..guestCount-1)
  const [assignments, setAssignments] = useState<Record<number, number>>({});

  const perPersonEqual = ways > 0 ? total / ways : total;
  const perPersonVat = ways > 0 ? vatAmount / ways : vatAmount;

  const linePrice = (c: CartItem) =>
    (c.item.price + c.modifiers.reduce((ms, m) => ms + m.priceDelta, 0)) * c.qty;

  const byGuestTotals = useMemo(() => {
    const subtotalSum = items.reduce((s, l) => s + linePrice(l), 0);
    const ratio = subtotalSum > 0 ? total / subtotalSum : 1;
    const buckets = Array.from({ length: guestCount }, (_, idx) => ({
      guest: idx + 1,
      items: [] as CartItem[],
      total: 0,
    }));
    items.forEach((item, idx) => {
      const g = Math.min(guestCount - 1, assignments[idx] ?? idx % guestCount);
      const lineTotal = linePrice(item) * ratio;
      buckets[g].items.push(item);
      buckets[g].total += lineTotal;
    });
    return buckets;
  }, [items, assignments, guestCount, total]);

  return (
    <div className="fixed inset-0 z-50 bg-[#121A16]/45 flex items-center justify-center p-4">
      <div className="w-full max-w-xl bg-white rounded-2xl border border-[#DCE3DF] overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-[#121A16] inline-flex items-center gap-2">
            <Split className="w-4 h-4 text-[#047857]" />
            Split Bill Calculator · बिल बाँडफाँड
          </h3>
          <button onClick={onClose} className="cursor-pointer p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1 text-xs">
          <div className="flex items-center justify-between bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl px-4 py-2.5">
            <span className="font-medium text-[#065F46]">Bill Total ({items.length} lines)</span>
            <span className="font-mono text-lg font-bold text-[#047857] tabular-nums">{formatMoney(total)}</span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 bg-[#F6F8F7] p-1 rounded-xl border border-[#DCE3DF]">
            <button
              onClick={() => setMode('equal')}
              className={`py-2 rounded-lg font-semibold cursor-pointer ${
                mode === 'equal' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              Equal Split (बराबर)
            </button>
            <button
              onClick={() => setMode('by_item')}
              className={`py-2 rounded-lg font-semibold cursor-pointer ${
                mode === 'by_item' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
              }`}
            >
              Split by Item (आइटम अनुसार)
            </button>
          </div>

          {mode === 'equal' ? (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="font-medium text-[#4B5B54] flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Number of Guests / Shares
                </p>
                <div className="grid grid-cols-7 gap-1.5">
                  {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <button
                      key={n}
                      onClick={() => setWays(n)}
                      className={`h-10 rounded-lg font-mono font-bold border cursor-pointer ${
                        ways === n
                          ? 'bg-[#047857] border-[#047857] text-white'
                          : 'bg-white border-[#DCE3DF] text-[#121A16]'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-[#F6F8F7] border border-[#DCE3DF] rounded-xl p-5 text-center space-y-1">
                <p className="text-xs text-[#6D7D76]">Each Guest Pays ({ways} ways)</p>
                <p className="font-mono text-3xl font-bold text-[#047857] tabular-nums">
                  {formatMoney(perPersonEqual)}
                </p>
                {vatAmount > 0 && (
                  <p className="text-[11px] font-mono text-[#6D7D76]">
                    Includes {formatMoney(perPersonVat)} VAT share
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[#4B5B54]">Guests:</span>
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    onClick={() => setGuestCount(n)}
                    className={`px-3 py-1 rounded-lg font-mono font-bold border cursor-pointer ${
                      guestCount === n
                        ? 'bg-[#047857] border-[#047857] text-white'
                        : 'bg-white border-[#DCE3DF]'
                    }`}
                  >
                    {n} Guests
                  </button>
                ))}
              </div>

              <div className="border border-[#DCE3DF] rounded-xl divide-y divide-[#DCE3DF]">
                {items.map((item, idx) => {
                  const activeGuest = Math.min(guestCount - 1, assignments[idx] ?? idx % guestCount);
                  return (
                    <div key={`${item.cartKey}_${idx}`} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-medium text-[#121A16] truncate">{item.qty}× {item.item.name}</p>
                        <p className="font-mono text-[11px] text-[#6D7D76]">
                          {formatMoney(linePrice(item))}
                        </p>
                      </div>
                      <div className="flex gap-1 shrink-0">
                        {Array.from({ length: guestCount }, (_, gIdx) => (
                          <button
                            key={gIdx}
                            onClick={() => setAssignments((p) => ({ ...p, [idx]: gIdx }))}
                            className={`w-7 h-7 rounded font-mono font-bold text-[11px] cursor-pointer ${
                              activeGuest === gIdx
                                ? 'bg-[#047857] text-white'
                                : 'bg-[#EFF4F1] text-[#4B5B54]'
                            }`}
                          >
                            G{gIdx + 1}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2">
                {byGuestTotals.map((b) => (
                  <div key={b.guest} className="p-3 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7]">
                    <p className="font-semibold text-[#121A16]">Guest {b.guest}</p>
                    <p className="text-[11px] text-[#6D7D76]">{b.items.length} item(s)</p>
                    <p className="font-mono text-base font-bold text-[#047857] tabular-nums mt-1">
                      {formatMoney(b.total)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-[#F6F8F7] border-t border-[#DCE3DF] flex gap-2 print:hidden">
          <button
            onClick={() => window.print()}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />Print Split Slip
          </button>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
