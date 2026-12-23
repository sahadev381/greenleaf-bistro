import { useMemo, useState } from 'react';
import { Check, Minus, Plus, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import type { MenuItem, ModifierOption, SelectedModifier } from '../types';

interface CustomizeItemModalProps {
  item: MenuItem;
  onClose: () => void;
  onConfirm: (payload: {
    item: MenuItem;
    qty: number;
    modifiers: SelectedModifier[];
    note: string;
  }) => void;
}

export function CustomizeItemModal({ item, onClose, onConfirm }: CustomizeItemModalProps) {
  const { modifiers, formatMoney } = useRestaurant();
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');

  // Match modifiers assigned to this item's category or "All"
  const grouped = useMemo(() => {
    const applicable = modifiers.filter((m) => {
      if (!m.available) return false;
      const cats = m.categories.split(',').map((c) => c.trim().toLowerCase());
      return cats.includes('all') || cats.includes(item.category.toLowerCase());
    });
    const map = new Map<string, { type: 'single' | 'multi'; options: ModifierOption[] }>();
    for (const m of applicable) {
      const existing = map.get(m.group) || { type: m.selectionType, options: [] };
      existing.options.push(m);
      map.set(m.group, existing);
    }
    return Array.from(map.entries());
  }, [modifiers, item.category]);

  // Default select first option of each single-choice group
  const [selectedCodes, setSelectedCodes] = useState<string[]>(() => {
    const defaults: string[] = [];
    for (const [, cfg] of grouped) {
      if (cfg.type === 'single' && cfg.options[0]) {
        defaults.push(cfg.options[0].code);
      }
    }
    return defaults;
  });

  const toggleOption = (opt: ModifierOption, groupOptions: ModifierOption[]) => {
    if (opt.selectionType === 'single') {
      const groupCodes = new Set(groupOptions.map((o) => o.code));
      setSelectedCodes((prev) => [...prev.filter((c) => !groupCodes.has(c)), opt.code]);
    } else {
      setSelectedCodes((prev) =>
        prev.includes(opt.code) ? prev.filter((c) => c !== opt.code) : [...prev, opt.code]
      );
    }
  };

  const selectedMods: SelectedModifier[] = useMemo(() => {
    return modifiers
      .filter((m) => selectedCodes.includes(m.code))
      .map((m) => ({
        code: m.code,
        group: m.group,
        name: m.name,
        priceDelta: m.priceDelta,
        costDelta: m.costDelta,
      }));
  }, [modifiers, selectedCodes]);

  const unitTotal = item.price + selectedMods.reduce((s, m) => s + m.priceDelta, 0);
  const lineTotal = unitTotal * qty;

  return (
    <div className="fixed inset-0 z-50 bg-[#121A16]/40 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-lg bg-white rounded-t-xl sm:rounded-xl border border-[#DCE3DF] max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-start justify-between gap-3">
          <div>
            <p className="text-xs text-[#047857] font-medium">
              {item.category} · {item.prepMinutes} min
            </p>
            <h3 className="font-display text-lg font-bold text-[#121A16]">{item.name}</h3>
            <p className="text-xs text-[#6D7D76] mt-0.5">{item.description}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close customize dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[#4B5B54] hover:bg-[#EFF4F1] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modifier Groups */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {grouped.map(([groupName, cfg]) => (
            <div key={groupName}>
              <div className="flex items-center justify-between mb-2">
                <h4 className="text-xs font-semibold text-[#121A16]">{groupName}</h4>
                <span className="text-[11px] text-[#6D7D76]">
                  {cfg.type === 'single' ? 'Choose 1' : 'Optional multi-select'}
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                {cfg.options.map((opt) => {
                  const active = selectedCodes.includes(opt.code);
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleOption(opt, cfg.options)}
                      className={`px-3 py-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#ECFDF5] border-[#047857] text-[#064E3B]'
                          : 'bg-white border-[#DCE3DF] text-[#121A16] hover:bg-[#F6F8F7]'
                      }`}
                    >
                      <span className="flex items-center gap-2 text-xs font-medium">
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                            active
                              ? 'bg-[#047857] border-[#047857] text-white'
                              : 'border-[#C3CEC8] bg-white'
                          }`}
                        >
                          {active && <Check className="w-3 h-3" />}
                        </span>
                        {opt.name}
                      </span>
                      <span className="font-mono text-[11px] text-[#4B5B54] tabular-nums shrink-0">
                        {opt.priceDelta > 0 ? `+${formatMoney(opt.priceDelta)}` : 'Free'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}

          <div>
            <label className="block text-xs font-semibold text-[#121A16] mb-1.5">
              Special Kitchen Note
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Dressing on side, allergy note, extra napkins..."
              className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm focus:outline-none focus:border-[#047857]"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-[#DCE3DF] bg-[#F6F8F7] flex items-center gap-3">
          <div className="flex items-center gap-1 bg-white border border-[#DCE3DF] rounded-lg p-1">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              className="w-8 h-8 rounded flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums">{qty}</span>
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              className="w-8 h-8 rounded flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onConfirm({ item, qty, modifiers: selectedMods, note: note.trim() });
              onClose();
            }}
            className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#047857] text-white text-sm font-semibold flex items-center justify-between hover:bg-[#065F46] cursor-pointer"
          >
            <span>Add to Order</span>
            <span className="font-mono tabular-nums">{formatMoney(lineTotal)}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
