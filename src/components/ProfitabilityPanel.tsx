import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Download,
  Plus,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useRestaurant } from '../context/RestaurantContext';

type Quadrant = 'Star' | 'Plowhorse' | 'Puzzle' | 'Dog';

const QUADRANT_META: Record<
  Quadrant,
  { badge: string; dot: string; hint: string }
> = {
  Star: {
    badge: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    dot: '#047857',
    hint: 'High profit & high demand — promote prominently & keep quality consistent',
  },
  Plowhorse: {
    badge: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    dot: '#1D4ED8',
    hint: 'Popular but lower margin — nudge price up or trim recipe portion cost',
  },
  Puzzle: {
    badge: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    dot: '#D97706',
    hint: 'High margin but slow seller — feature on QR menu & staff upsell',
  },
  Dog: {
    badge: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    dot: '#B91C1C',
    hint: 'Low margin & low sales — rework recipe or prune from menu',
  },
};

export function ProfitabilityPanel() {
  const {
    menu,
    recipes,
    inventory,
    orders,
    formatMoney,
    saveRecipe,
    deleteRecipe,
    notify,
  } = useRestaurant();

  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('All');
  const [quadFilter, setQuadFilter] = useState<'all' | Quadrant>('all');
  const [sortBy, setSortBy] = useState<'profit' | 'foodCost' | 'sold' | 'margin'>('profit');
  const [targetFoodCostPct, setTargetFoodCostPct] = useState(32);
  const [expandedSku, setExpandedSku] = useState<string | null>(null);

  // Inline recipe BOM add form
  const [newIngSku, setNewIngSku] = useState('');
  const [newIngQty, setNewIngQty] = useState('0.1');

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(menu.map((m) => m.category)))],
    [menu]
  );

  const kitchenInventory = useMemo(
    () => inventory.filter((i) => i.category !== 'Linen'),
    [inventory]
  );

  const { rows, avgMargin, avgSold } = useMemo(() => {
    const invMap = new Map(inventory.map((i) => [i.sku, i]));
    const soldMap = new Map<string, number>();
    orders
      .filter((o) => o.status !== 'cancelled')
      .forEach((o) => {
        o.items.forEach((it) => {
          soldMap.set(it.sku, (soldMap.get(it.sku) || 0) + it.qty);
        });
      });

    const base = menu.map((item) => {
      const mapped = recipes
        .filter((r) => r.menuSku === item.sku)
        .map((r) => {
          const ing = invMap.get(r.ingredientSku);
          const unitCost = ing?.unitCost ?? 0;
          return {
            recipeId: r.id,
            sku: r.ingredientSku,
            name: ing?.ingredient || r.ingredientSku,
            unit: ing?.unit || 'unit',
            qty: r.qtyPerServing,
            unitCost,
            lineCost: Number((unitCost * r.qtyPerServing).toFixed(2)),
          };
        });

      const recipeCost = mapped.reduce((s, x) => s + x.lineCost, 0);
      const effectiveCost = mapped.length > 0 && recipeCost > 0 ? recipeCost : item.cost;
      const foodCostPct = item.price > 0 ? (effectiveCost / item.price) * 100 : 0;
      const unitMargin = item.price - effectiveCost;
      const unitsSold = soldMap.get(item.sku) || 0;
      const revenue = unitsSold * item.price;
      const totalProfit = unitsSold * unitMargin;
      const suggestedPrice =
        effectiveCost > 0 ? Math.ceil((effectiveCost / (targetFoodCostPct / 100)) / 5) * 5 : item.price;

      return {
        item,
        mapped,
        hasRecipe: mapped.length > 0,
        effectiveCost,
        foodCostPct,
        unitMargin,
        unitsSold,
        revenue,
        totalProfit,
        suggestedPrice,
      };
    });

    const avgM =
      base.length > 0 ? base.reduce((s, r) => s + r.unitMargin, 0) / base.length : 0;
    const activeSold = base.filter((r) => r.unitsSold > 0);
    const avgS =
      activeSold.length > 0
        ? activeSold.reduce((s, r) => s + r.unitsSold, 0) / activeSold.length
        : 1;

    const classified = base.map((r) => {
      const highMargin = r.unitMargin >= avgM;
      const highPop = r.unitsSold >= avgS;
      const quadrant: Quadrant =
        highMargin && highPop
          ? 'Star'
          : !highMargin && highPop
            ? 'Plowhorse'
            : highMargin && !highPop
              ? 'Puzzle'
              : 'Dog';
      return { ...r, quadrant };
    });

    return { rows: classified, avgMargin: avgM, avgSold: avgS };
  }, [menu, recipes, inventory, orders, targetFoodCostPct]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((r) => {
        if (catFilter !== 'All' && r.item.category !== catFilter) return false;
        if (quadFilter !== 'all' && r.quadrant !== quadFilter) return false;
        if (!q) return true;
        return (
          r.item.name.toLowerCase().includes(q) ||
          r.item.sku.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'foodCost') return b.foodCostPct - a.foodCostPct;
        if (sortBy === 'sold') return b.unitsSold - a.unitsSold;
        if (sortBy === 'margin') return b.unitMargin - a.unitMargin;
        return b.totalProfit - a.totalProfit;
      });
  }, [rows, query, catFilter, quadFilter, sortBy]);

  const summary = useMemo(() => {
    const totalRev = rows.reduce((s, r) => s + r.revenue, 0);
    const totalProfit = rows.reduce((s, r) => s + r.totalProfit, 0);
    const avgFoodCost =
      rows.length > 0 ? rows.reduce((s, r) => s + r.foodCostPct, 0) / rows.length : 0;
    const highCostCount = rows.filter((r) => r.foodCostPct > targetFoodCostPct).length;
    const counts: Record<Quadrant, number> = { Star: 0, Plowhorse: 0, Puzzle: 0, Dog: 0 };
    rows.forEach((r) => {
      counts[r.quadrant] += 1;
    });
    return { totalRev, totalProfit, avgFoodCost, highCostCount, counts };
  }, [rows, targetFoodCostPct]);

  // SVG Matrix bounds
  const chartBounds = useMemo(() => {
    const maxSold = Math.max(avgSold * 2, ...rows.map((r) => r.unitsSold), 5);
    const maxMargin = Math.max(avgMargin * 2, ...rows.map((r) => r.unitMargin), 100);
    const minMargin = Math.min(0, ...rows.map((r) => r.unitMargin));
    return { maxSold, maxMargin, minMargin };
  }, [rows, avgSold, avgMargin]);

  const handleAddRecipeRow = async (menuSku: string) => {
    const ingSku = newIngSku || kitchenInventory[0]?.sku;
    const qty = Number(newIngQty);
    if (!ingSku || !Number.isFinite(qty) || qty <= 0) {
      notify('Choose an ingredient and enter a positive serving qty.', 'amber');
      return;
    }
    await saveRecipe({
      id: `RCP_${menuSku}_${ingSku}_${Date.now().toString().slice(-4)}`,
      menuSku,
      ingredientSku: ingSku,
      qtyPerServing: qty,
    });
    setNewIngQty('0.1');
  };

  const handleExport = () => {
    const data = filtered.map((r) => ({
      SKU: r.item.sku,
      Dish: r.item.name,
      Category: r.item.category,
      Quadrant: r.quadrant,
      Price: r.item.price,
      RecipeCost: Number(r.effectiveCost.toFixed(2)),
      Source: r.hasRecipe ? 'Recipe BOM' : 'Manual Cost',
      FoodCostPct: Number(r.foodCostPct.toFixed(1)),
      TargetFoodCostPct: targetFoodCostPct,
      SuggestedPrice: r.suggestedPrice,
      UnitMargin: Number(r.unitMargin.toFixed(2)),
      UnitsSold: r.unitsSold,
      TotalProfit: Number(r.totalProfit.toFixed(2)),
      Action: QUADRANT_META[r.quadrant].hint,
    }));
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Menu Engineering');
    XLSX.writeFile(wb, `menu_engineering_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('Exported Menu Engineering & Recipe Costing workbook.');
  };

  const W = 560;
  const H = 220;
  const PAD = 32;
  const xFor = (sold: number) => PAD + (sold / chartBounds.maxSold) * (W - PAD * 2);
  const yFor = (margin: number) =>
    H - PAD - ((margin - chartBounds.minMargin) / Math.max(1, chartBounds.maxMargin - chartBounds.minMargin)) * (H - PAD * 2);
  const midX = xFor(avgSold);
  const midY = yFor(avgMargin);

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Avg Food Cost %</p>
          <p
            className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
              summary.avgFoodCost > targetFoodCostPct ? 'text-[#B91C1C]' : 'text-[#047857]'
            }`}
          >
            {summary.avgFoodCost.toFixed(1)}%
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-0.5">Target threshold: {targetFoodCostPct}%</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Dish Gross Profit</p>
          <p className="font-mono text-2xl font-bold text-[#047857] tabular-nums mt-1">
            {formatMoney(summary.totalProfit)}
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-0.5">
            From {formatMoney(summary.totalRev)} item sales
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Stars / Puzzles</p>
          <p className="font-mono text-2xl font-bold text-[#121A16] tabular-nums mt-1">
            {summary.counts.Star} <span className="text-sm text-[#6D7D76]">/ {summary.counts.Puzzle}</span>
          </p>
          <p className="text-[11px] text-[#047857] mt-0.5 flex items-center gap-1">
            <Sparkles className="w-3 h-3" /> High-margin dishes
          </p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Above Target (&gt;{targetFoodCostPct}%)</p>
          <p
            className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
              summary.highCostCount > 0 ? 'text-[#B45309]' : 'text-[#047857]'
            }`}
          >
            {summary.highCostCount}
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-0.5">Dishes needing price/BOM review</p>
        </div>
      </div>

      {/* Interactive Menu Engineering Scatter Matrix + Food-Cost Target Control */}
      <div className="grid lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-[#DCE3DF] rounded-xl p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <h3 className="font-display font-bold text-[#121A16]">
              Menu Engineering Matrix (Margin vs Popularity)
            </h3>
            <span className="text-[10px] font-mono text-[#6D7D76]">
              Click any dish dot to inspect / edit its recipe cost BOM
            </span>
          </div>
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[440px] h-52 bg-[#F6F8F7] rounded-lg border border-[#DCE3DF]">
              {/* Quadrant tinted zones */}
              <rect x={PAD} y={PAD} width={Math.max(0, midX - PAD)} height={Math.max(0, midY - PAD)} fill="#FFFBEB" opacity="0.65" />
              <rect x={midX} y={PAD} width={Math.max(0, W - PAD - midX)} height={Math.max(0, midY - PAD)} fill="#ECFDF5" opacity="0.75" />
              <rect x={PAD} y={midY} width={Math.max(0, midX - PAD)} height={Math.max(0, H - PAD - midY)} fill="#FEF2F2" opacity="0.55" />
              <rect x={midX} y={midY} width={Math.max(0, W - PAD - midX)} height={Math.max(0, H - PAD - midY)} fill="#EFF6FF" opacity="0.65" />

              {/* Crosshair benchmark lines */}
              <line x1={midX} y1={PAD} x2={midX} y2={H - PAD} stroke="#6D7D76" strokeDasharray="4 4" strokeWidth="1" />
              <line x1={PAD} y1={midY} x2={W - PAD} y2={midY} stroke="#6D7D76" strokeDasharray="4 4" strokeWidth="1" />

              {/* Quadrant labels */}
              <text x={PAD + 6} y={PAD + 13} fontSize="10" fontWeight="700" fill="#B45309">PUZZLES (Upsell)</text>
              <text x={W - PAD - 6} y={PAD + 13} fontSize="10" fontWeight="700" fill="#047857" textAnchor="end">STARS (Promote)</text>
              <text x={PAD + 6} y={H - PAD - 6} fontSize="10" fontWeight="700" fill="#B91C1C">DOGS (Rework)</text>
              <text x={W - PAD - 6} y={H - PAD - 6} fontSize="10" fontWeight="700" fill="#1D4ED8" textAnchor="end">PLOWHORSES (Nudge Price)</text>

              {/* Axis captions */}
              <text x={W / 2} y={H - 8} fontSize="10" fill="#4B5B54" textAnchor="middle">Units Sold (Popularity →)</text>
              <text x={12} y={H / 2} fontSize="10" fill="#4B5B54" textAnchor="middle" transform={`rotate(-90 12 ${H / 2})`}>Unit Margin ↑</text>

              {/* Dish data points */}
              {filtered.map((r) => {
                const cx = Math.min(W - PAD - 5, Math.max(PAD + 5, xFor(r.unitsSold)));
                const cy = Math.min(H - PAD - 5, Math.max(PAD + 5, yFor(r.unitMargin)));
                const isSelected = expandedSku === r.item.sku;
                return (
                  <g
                    key={r.item.sku}
                    onClick={() => setExpandedSku(r.item.sku)}
                    className="cursor-pointer"
                  >
                    <title>{`${r.item.name} (${r.quadrant}) — Sold: ${r.unitsSold}, Margin: ${formatMoney(r.unitMargin)}, FC%: ${r.foodCostPct.toFixed(1)}%`}</title>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 7.5 : 5.5}
                      fill={QUADRANT_META[r.quadrant].dot}
                      stroke="#FFFFFF"
                      strokeWidth={isSelected ? 2.5 : 1.5}
                      opacity={0.92}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#DCE3DF] rounded-xl p-4 flex flex-col justify-between gap-4 text-xs">
          <div className="space-y-3">
            <h3 className="font-display font-bold text-[#121A16]">Target Food-Cost % Pricing</h3>
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono">
                <span className="text-[#4B5B54]">Target Ceiling</span>
                <span className="font-bold text-[#047857]">{targetFoodCostPct}%</span>
              </div>
              <input
                type="range"
                min={18}
                max={48}
                step={1}
                value={targetFoodCostPct}
                onChange={(e) => setTargetFoodCostPct(Number(e.target.value))}
                className="w-full accent-[#047857] cursor-pointer"
              />
              <p className="text-[11px] text-[#6D7D76] leading-relaxed">
                Slide to calculate ideal selling prices rounded to the nearest रू 5 so every dish stays under your target food cost %.
              </p>
            </div>
          </div>
          <div className="space-y-1.5 border-t border-[#DCE3DF] pt-3">
            <p className="font-mono text-[11px] text-[#4B5B54]">
              Benchmarks: Avg Margin <strong>{formatMoney(avgMargin)}</strong> · Avg Sold <strong>{avgSold.toFixed(1)}</strong>
            </p>
            <button
              onClick={handleExport}
              className="w-full h-9 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[#047857] hover:text-[#047857] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export Menu Engineering (.xlsx)
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setQuadFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              quadFilter === 'all'
                ? 'bg-[#121A16] text-white border-[#121A16]'
                : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
            }`}
          >
            All ({rows.length})
          </button>
          {(['Star', 'Plowhorse', 'Puzzle', 'Dog'] as Quadrant[]).map((q) => (
            <button
              key={q}
              onClick={() => setQuadFilter(q)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                quadFilter === q
                  ? `${QUADRANT_META[q].badge} ring-1 ring-current`
                  : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              {q} ({summary.counts[q]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dish or SKU..."
              className="h-9 pl-8 pr-3 rounded-lg bg-white border border-[#DCE3DF] text-xs w-44"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs"
          >
            {categories.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs"
          >
            <option value="profit">Sort: Total Profit</option>
            <option value="foodCost">Sort: Food Cost %</option>
            <option value="margin">Sort: Unit Margin</option>
            <option value="sold">Sort: Units Sold</option>
          </select>
        </div>
      </div>

      {/* Recipe Costing & Profitability Table */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Dish / Live Recipe BOM</th>
                <th className="text-left px-3 py-3 font-medium">Matrix</th>
                <th className="text-right px-3 py-3 font-medium">Price</th>
                <th className="text-right px-3 py-3 font-medium">Recipe Cost</th>
                <th className="text-right px-3 py-3 font-medium">Food Cost %</th>
                <th className="text-right px-3 py-3 font-medium">Suggested @ {targetFoodCostPct}%</th>
                <th className="text-right px-3 py-3 font-medium">Sold</th>
                <th className="text-right px-4 py-3 font-medium">Total Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {filtered.map((r) => {
                const isOpen = expandedSku === r.item.sku;
                const highCost = r.foodCostPct > targetFoodCostPct;
                return (
                  <tr key={r.item.sku} className="hover:bg-[#F6F8F7] align-top">
                    <td className="px-4 py-3">
                      <button
                        onClick={() => setExpandedSku(isOpen ? null : r.item.sku)}
                        className="flex items-center gap-1.5 text-left font-semibold text-[#121A16] hover:text-[#047857] cursor-pointer"
                      >
                        {isOpen ? <ChevronUp className="w-3.5 h-3.5 shrink-0" /> : <ChevronDown className="w-3.5 h-3.5 shrink-0" />}
                        <span>{r.item.name}</span>
                      </button>
                      <p className="text-[10px] font-mono text-[#6D7D76] pl-5">
                        {r.item.sku} · {r.item.category} · {r.hasRecipe ? `${r.mapped.length} ingredients` : 'Manual cost'}
                      </p>

                      {isOpen && (
                        <div className="mt-2.5 ml-5 p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] space-y-2 text-[11px] min-w-[290px]">
                          <p className="font-semibold text-[#047857] flex items-center gap-1">
                            <TrendingUp className="w-3 h-3" />
                            {QUADRANT_META[r.quadrant].hint}
                          </p>
                          {r.mapped.length === 0 ? (
                            <p className="text-[#6D7D76]">No recipe BOM mapped yet. Add ingredients below to compute live food cost:</p>
                          ) : (
                            <div className="divide-y divide-[#DCE3DF] bg-white rounded border border-[#DCE3DF]">
                              {r.mapped.map((m) => (
                                <div key={m.recipeId} className="px-2.5 py-1.5 flex items-center justify-between gap-2 font-mono">
                                  <span className="text-[#121A16] truncate">{m.name}</span>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <span className="text-[#6D7D76]">{m.qty} {m.unit}</span>
                                    <span className="font-semibold">{formatMoney(m.lineCost)}</span>
                                    <button
                                      onClick={() => void deleteRecipe(m.recipeId)}
                                      className="text-[#B91C1C] cursor-pointer"
                                      aria-label="Remove ingredient"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Inline Add Ingredient Form */}
                          {kitchenInventory.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <select
                                value={newIngSku || kitchenInventory[0]?.sku}
                                onChange={(e) => setNewIngSku(e.target.value)}
                                className="flex-1 min-w-[130px] h-7 px-2 rounded border border-[#DCE3DF] bg-white text-[11px]"
                              >
                                {kitchenInventory.map((inv) => (
                                  <option key={inv.id} value={inv.sku}>
                                    {inv.ingredient} ({formatMoney(inv.unitCost)}/{inv.unit})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                value={newIngQty}
                                onChange={(e) => setNewIngQty(e.target.value)}
                                className="w-16 h-7 px-1.5 rounded border border-[#DCE3DF] bg-white font-mono text-[11px]"
                              />
                              <button
                                onClick={() => void handleAddRecipeRow(r.item.sku)}
                                className="h-7 px-2.5 rounded bg-[#047857] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                Add
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${QUADRANT_META[r.quadrant].badge}`}>
                        {r.quadrant}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {formatMoney(r.item.price)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#4B5B54]">
                      {formatMoney(r.effectiveCost)}
                    </td>
                    <td
                      className={`px-3 py-3 text-right font-mono tabular-nums font-semibold ${
                        highCost ? 'text-[#B91C1C]' : 'text-[#047857]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 justify-end">
                        {highCost && <AlertTriangle className="w-3 h-3" />}
                        {r.foodCostPct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[#4B5B54]">
                      {r.suggestedPrice > r.item.price ? (
                        <span className="font-semibold text-[#B45309]">{formatMoney(r.suggestedPrice)}</span>
                      ) : (
                        <span className="text-[#047857]">OK</span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">
                      {r.unitsSold}
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-[#047857]">
                      {formatMoney(r.totalProfit)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
