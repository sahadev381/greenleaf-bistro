import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import type { MenuItem } from '../types';

interface ComputedIngredient {
  recipeId: string;
  sku: string;
  name: string;
  unit: string;
  qty: number;
  unitCost: number;
  lineCost: number;
  sharePct: number;
}

interface ComputedDishCost {
  item: MenuItem;
  ingredients: ComputedIngredient[];
  hasRecipe: boolean;
  rawIngredientCost: number;
  wastageCost: number;
  packagingCost: number;
  effectiveCost: number;
  foodCostPct: number;
  marginNpr: number;
  marginPct: number;
  suggestedPrice: number;
  status: 'healthy' | 'warning' | 'high' | 'unmapped';
}

export function RecipeCostingCalculator() {
  const {
    menu,
    recipes,
    inventory,
    formatMoney,
    saveRecipe,
    deleteRecipe,
    saveMenuItem,
    notify,
  } = useRestaurant();

  const [targetFcPct, setTargetFcPct] = useState(32);
  const [wastagePct, setWastagePct] = useState(5);
  const [packagingNpr, setPackagingNpr] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'high' | 'unmapped' | 'healthy'>('all');
  const [selectedSku, setSelectedSku] = useState<string>(menu[0]?.sku || '');
  const [whatIfPrice, setWhatIfPrice] = useState<string>('');

  // Quick-add ingredient form
  const [addIngSku, setAddIngSku] = useState<string>('');
  const [addIngQty, setAddIngQty] = useState<string>('0.1');

  const kitchenInventory = useMemo(
    () => inventory.filter((i) => i.category !== 'Linen'),
    [inventory]
  );

  const computed = useMemo<ComputedDishCost[]>(() => {
    const invMap = new Map(inventory.map((i) => [i.sku, i]));
    return menu.map((item) => {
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
            lineCost: unitCost * r.qtyPerServing,
            sharePct: 0,
          };
        });

      const rawIng = mapped.reduce((s, x) => s + x.lineCost, 0);
      const hasRecipe = mapped.length > 0;
      const baseCost = hasRecipe && rawIng > 0 ? rawIng : item.cost;
      const wastageCost = baseCost * (Math.max(0, wastagePct) / 100);
      const packagingCost = Math.max(0, packagingNpr);
      const effectiveCost = baseCost + wastageCost + packagingCost;

      const ingredients = mapped.map((m) => ({
        ...m,
        sharePct: rawIng > 0 ? (m.lineCost / rawIng) * 100 : 0,
      }));

      const price = item.price > 0 ? item.price : 0;
      const foodCostPct = price > 0 ? (effectiveCost / price) * 100 : 0;
      const marginNpr = price - effectiveCost;
      const marginPct = price > 0 ? (marginNpr / price) * 100 : 0;
      const suggestedRaw = targetFcPct > 0 ? effectiveCost / (targetFcPct / 100) : price;
      const suggestedPrice = Math.max(0, Math.ceil(suggestedRaw / 5) * 5);

      let status: ComputedDishCost['status'] = 'healthy';
      if (!hasRecipe) status = 'unmapped';
      else if (foodCostPct > targetFcPct + 6) status = 'high';
      else if (foodCostPct > targetFcPct) status = 'warning';

      return {
        item,
        ingredients,
        hasRecipe,
        rawIngredientCost: rawIng,
        wastageCost,
        packagingCost,
        effectiveCost,
        foodCostPct,
        marginNpr,
        marginPct,
        suggestedPrice,
        status,
      };
    });
  }, [menu, recipes, inventory, targetFcPct, wastagePct, packagingNpr]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return computed.filter((row) => {
      if (filter === 'high' && row.status !== 'high' && row.status !== 'warning') return false;
      if (filter === 'unmapped' && row.hasRecipe) return false;
      if (filter === 'healthy' && row.status !== 'healthy') return false;
      if (!q) return true;
      return (
        row.item.name.toLowerCase().includes(q) ||
        row.item.sku.toLowerCase().includes(q) ||
        (row.item.nameNp || '').toLowerCase().includes(q) ||
        row.item.category.toLowerCase().includes(q)
      );
    });
  }, [computed, search, filter]);

  const selected = useMemo(
    () => computed.find((c) => c.item.sku === selectedSku) || filtered[0] || computed[0] || null,
    [computed, selectedSku, filtered]
  );

  const summary = useMemo(() => {
    if (computed.length === 0) {
      return { avgFc: 0, avgMarginPct: 0, avgMarginNpr: 0, highCount: 0, unmappedCount: 0 };
    }
    const valid = computed.filter((c) => c.item.price > 0);
    const avgFc = valid.length ? valid.reduce((s, c) => s + c.foodCostPct, 0) / valid.length : 0;
    const avgMarginPct = valid.length ? valid.reduce((s, c) => s + c.marginPct, 0) / valid.length : 0;
    const avgMarginNpr = valid.length ? valid.reduce((s, c) => s + c.marginNpr, 0) / valid.length : 0;
    const highCount = computed.filter((c) => c.status === 'high' || c.status === 'warning').length;
    const unmappedCount = computed.filter((c) => !c.hasRecipe).length;
    return { avgFc, avgMarginPct, avgMarginNpr, highCount, unmappedCount };
  }, [computed]);

  const activeSimPrice = (() => {
    if (!selected) return 0;
    const parsed = Number(whatIfPrice);
    return whatIfPrice !== '' && Number.isFinite(parsed) && parsed > 0 ? parsed : selected.item.price;
  })();
  const simFcPct = selected && activeSimPrice > 0 ? (selected.effectiveCost / activeSimPrice) * 100 : 0;
  const simMarginNpr = selected ? activeSimPrice - selected.effectiveCost : 0;
  const simMarginPct = selected && activeSimPrice > 0 ? (simMarginNpr / activeSimPrice) * 100 : 0;

  const selectedInv = kitchenInventory.find((i) => i.sku === (addIngSku || kitchenInventory[0]?.sku));
  const previewAddCost = (selectedInv?.unitCost ?? 0) * (Math.max(0, Number(addIngQty) || 0));

  const handleAddIngredient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    const sku = addIngSku || kitchenInventory[0]?.sku;
    const qty = Number(addIngQty);
    if (!sku || !Number.isFinite(qty) || qty <= 0) {
      notify('Select an ingredient and enter a valid quantity > 0.', 'amber');
      return;
    }
    await saveRecipe({
      id: `RCP_${selected.item.sku}_${sku}_${Date.now().toString(36)}`.replace(/[^a-zA-Z0-9_-]/g, ''),
      menuSku: selected.item.sku,
      ingredientSku: sku,
      qtyPerServing: qty,
    });
    setAddIngQty('0.1');
    notify(`Added ${sku} to ${selected.item.name} recipe`);
  };

  const handleSyncCostToMenu = async (row: ComputedDishCost) => {
    await saveMenuItem({
      ...row.item,
      cost: Number(row.effectiveCost.toFixed(2)),
    });
    notify(`Synced cost (${formatMoney(row.effectiveCost)}) to ${row.item.name}`);
  };

  const handleApplyPriceToMenu = async (row: ComputedDishCost, nextPrice: number) => {
    if (!Number.isFinite(nextPrice) || nextPrice <= 0) return;
    await saveMenuItem({
      ...row.item,
      price: Math.round(nextPrice),
    });
    setWhatIfPrice('');
    notify(`Updated ${row.item.name} price to ${formatMoney(Math.round(nextPrice))}`);
  };

  const handleExportCosting = () => {
    const wb = XLSX.utils.book_new();
    const sheetRows = computed.map((c) => ({
      SKU: c.item.sku,
      Dish: c.item.name,
      Category: c.item.category,
      SellingPrice: c.item.price,
      HasRecipeBOM: c.hasRecipe ? 'Yes' : 'No',
      RawIngredientCost: Number(c.rawIngredientCost.toFixed(2)),
      WastageCost: Number(c.wastageCost.toFixed(2)),
      PackagingCost: Number(c.packagingCost.toFixed(2)),
      TotalEffectiveCost: Number(c.effectiveCost.toFixed(2)),
      FoodCostPct: Number(c.foodCostPct.toFixed(1)),
      GrossMarginNPR: Number(c.marginNpr.toFixed(2)),
      GrossMarginPct: Number(c.marginPct.toFixed(1)),
      SuggestedPrice: c.suggestedPrice,
      Status: c.status.toUpperCase(),
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(sheetRows), 'Recipe Costing');

    const bomRows = computed.flatMap((c) =>
      c.ingredients.map((ing) => ({
        MenuSKU: c.item.sku,
        Dish: c.item.name,
        IngredientSKU: ing.sku,
        Ingredient: ing.name,
        Unit: ing.unit,
        QtyPerServing: ing.qty,
        UnitCost: ing.unitCost,
        LineCost: Number(ing.lineCost.toFixed(2)),
        CostSharePct: Number(ing.sharePct.toFixed(1)),
      }))
    );
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(bomRows), 'Ingredient Breakdown');
    XLSX.writeFile(wb, `Recipe_Costing_Margins_${new Date().toISOString().slice(0, 10)}.xlsx`);
    notify('Exported Recipe Costing & Ingredient Margins workbook (.xlsx)');
  };

  const barTotal = selected && activeSimPrice > 0 ? activeSimPrice : 1;
  const barIngPct = selected ? Math.min(100, ((selected.hasRecipe ? selected.rawIngredientCost : selected.item.cost) / barTotal) * 100) : 0;
  const barOverheadPct = selected ? Math.min(100 - barIngPct, ((selected.wastageCost + selected.packagingCost) / barTotal) * 100) : 0;
  const barMarginPct = Math.max(0, 100 - barIngPct - barOverheadPct);

  return (
    <div className="p-4 sm:p-5 space-y-5 bg-[#F6F8F7]">
      {/* Header Controls */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-white border border-[#DCE3DF] rounded-xl p-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] flex items-center justify-center shrink-0">
            <Calculator className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-[#121A16]">
              Recipe Costing &amp; Margin Calculator
            </h3>
            <p className="text-xs text-[#6D7D76]">
              Live ingredient BOM costing synced with your Inventory sheet. Adjust target food cost, trim wastage, and packaging to price profitably.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-medium text-[#4B5B54] block">Target Food Cost %</span>
            <input
              type="number"
              min={10}
              max={75}
              value={targetFcPct}
              onChange={(e) => setTargetFcPct(Math.max(10, Math.min(75, Number(e.target.value) || 32)))}
              className="w-24 h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono text-right"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[#4B5B54] block">Wastage / Trim %</span>
            <input
              type="number"
              min={0}
              max={40}
              step={0.5}
              value={wastagePct}
              onChange={(e) => setWastagePct(Math.max(0, Math.min(40, Number(e.target.value) || 0)))}
              className="w-24 h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono text-right"
            />
          </label>
          <label className="space-y-1">
            <span className="font-medium text-[#4B5B54] block">Pack Cost / Order</span>
            <input
              type="number"
              min={0}
              step={5}
              value={packagingNpr}
              onChange={(e) => setPackagingNpr(Math.max(0, Number(e.target.value) || 0))}
              className="w-24 h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono text-right"
            />
          </label>
          <button
            onClick={handleExportCosting}
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export .xlsx
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Avg Food Cost %</p>
          <p
            className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
              summary.avgFc > targetFcPct + 6
                ? 'text-[#B91C1C]'
                : summary.avgFc > targetFcPct
                  ? 'text-[#B45309]'
                  : 'text-[#047857]'
            }`}
          >
            {summary.avgFc.toFixed(1)}%
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-0.5 font-mono">Target ≤ {targetFcPct}%</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Avg Gross Margin</p>
          <p className="font-mono text-2xl font-bold text-[#047857] tabular-nums mt-1">
            {summary.avgMarginPct.toFixed(1)}%
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-0.5 font-mono">{formatMoney(summary.avgMarginNpr)} / dish</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Above Target Cost</p>
          <p className={`font-mono text-2xl font-bold tabular-nums mt-1 ${summary.highCount > 0 ? 'text-[#B45309]' : 'text-[#047857]'}`}>
            {summary.highCount}
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-0.5">Review pricing or portion</p>
        </div>
        <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
          <p className="text-xs text-[#6D7D76]">Unmapped Dishes</p>
          <p className={`font-mono text-2xl font-bold tabular-nums mt-1 ${summary.unmappedCount > 0 ? 'text-[#1D4ED8]' : 'text-[#047857]'}`}>
            {summary.unmappedCount}
          </p>
          <p className="text-[11px] text-[#6D7D76] mt-0.5">Using manual menu cost</p>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid xl:grid-cols-12 gap-5 items-start">
        {/* Left: Dish Margin Table */}
        <div className="xl:col-span-6 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="p-3 border-b border-[#DCE3DF] flex flex-wrap items-center gap-2 bg-[#EFF4F1]">
            <div className="relative flex-1 min-w-[160px]">
              <Search className="w-3.5 h-3.5 text-[#6D7D76] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search dish or SKU..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs"
              />
            </div>
            <div className="flex gap-1">
              {(
                [
                  ['all', 'All'],
                  ['high', 'High Cost'],
                  ['unmapped', 'Unmapped'],
                  ['healthy', 'Healthy'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setFilter(id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    filter === id ? 'bg-[#047857] text-white' : 'bg-white border border-[#DCE3DF] text-[#4B5B54]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto max-h-[540px] overflow-y-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-[#F6F8F7] text-[#4B5B54]">
                <tr>
                  <th className="px-3 py-2 text-left border-b border-[#DCE3DF]">Dish</th>
                  <th className="px-2.5 py-2 text-right border-b border-[#DCE3DF]">Price</th>
                  <th className="px-2.5 py-2 text-right border-b border-[#DCE3DF]">Cost</th>
                  <th className="px-2.5 py-2 text-right border-b border-[#DCE3DF]">FC %</th>
                  <th className="px-2.5 py-2 text-right border-b border-[#DCE3DF]">Margin</th>
                  <th className="px-2.5 py-2 text-right border-b border-[#DCE3DF]">Ideal</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => {
                  const active = selected?.item.sku === row.item.sku;
                  return (
                    <tr
                      key={row.item.id}
                      onClick={() => {
                        setSelectedSku(row.item.sku);
                        setWhatIfPrice('');
                      }}
                      className={`border-b last:border-b-0 border-[#DCE3DF] cursor-pointer transition-colors ${
                        active ? 'bg-[#ECFDF5]' : 'hover:bg-[#F6F8F7]'
                      }`}
                    >
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#121A16] leading-tight">{row.item.name}</p>
                        <p className="font-mono text-[10px] text-[#6D7D76]">
                          {row.item.sku} · {row.hasRecipe ? `${row.ingredients.length} ing` : 'no BOM'}
                        </p>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{formatMoney(row.item.price)}</td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">{formatMoney(row.effectiveCost)}</td>
                      <td className="px-2.5 py-2.5 text-right font-mono font-bold tabular-nums">
                        <span
                          className={
                            row.status === 'high'
                              ? 'text-[#B91C1C]'
                              : row.status === 'warning'
                                ? 'text-[#B45309]'
                                : row.status === 'unmapped'
                                  ? 'text-[#1D4ED8]'
                                  : 'text-[#047857]'
                          }
                        >
                          {row.foodCostPct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-[#047857]">
                        {formatMoney(row.marginNpr)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-[#4B5B54]">
                        {formatMoney(row.suggestedPrice)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right: Selected Dish Workbench */}
        {selected && (
          <div className="xl:col-span-6 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#DCE3DF]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[#6D7D76]">{selected.item.sku}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                      selected.status === 'high'
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                        : selected.status === 'warning'
                          ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                          : selected.status === 'unmapped'
                            ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                            : 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                    }`}
                  >
                    {selected.status === 'healthy' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <AlertTriangle className="w-3 h-3" />
                    )}
                    {selected.status}
                  </span>
                </div>
                <h4 className="font-display text-lg font-bold text-[#121A16] mt-0.5">
                  {selected.item.name}
                </h4>
                {selected.item.nameNp && (
                  <p className="text-xs text-[#047857]">{selected.item.nameNp}</p>
                )}
              </div>

              <button
                onClick={() => void handleSyncCostToMenu(selected)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#047857] text-[#047857] text-xs font-semibold hover:bg-[#ECFDF5] cursor-pointer"
                title="Save calculated effective cost back to Menu sheet"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync Cost to Menu
              </button>
            </div>

            {/* Visual Cost vs Margin Bar */}
            <div className="space-y-2 text-xs">
              <div className="flex justify-between font-medium">
                <span className="text-[#4B5B54]">Price Breakdown at {formatMoney(activeSimPrice)}</span>
                <span className={`font-mono font-bold ${simFcPct > targetFcPct ? 'text-[#B91C1C]' : 'text-[#047857]'}`}>
                  FC {simFcPct.toFixed(1)}% · Margin {simMarginPct.toFixed(1)}%
                </span>
              </div>
              <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-[#EFF4F1] border border-[#DCE3DF]">
                <div style={{ width: `${barIngPct}%` }} className="bg-[#0F766E] transition-all" title="Ingredients" />
                <div style={{ width: `${barOverheadPct}%` }} className="bg-[#F59E0B] transition-all" title="Wastage + Packaging" />
                <div style={{ width: `${barMarginPct}%` }} className="bg-[#10B981] transition-all" title="Gross Margin" />
              </div>
              <div className="flex flex-wrap gap-4 text-[11px] text-[#6D7D76] font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#0F766E]" />
                  Ingredients: {formatMoney(selected.hasRecipe ? selected.rawIngredientCost : selected.item.cost)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />
                  Waste/Pack: {formatMoney(selected.wastageCost + selected.packagingCost)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[#10B981]" />
                  Profit: {formatMoney(simMarginNpr)}
                </span>
              </div>
            </div>

            {/* What-If Selling Price Simulator */}
            <div className="bg-[#F6F8F7] border border-[#DCE3DF] rounded-xl p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#121A16]">What-If Price Simulator</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => setWhatIfPrice(String(selected.suggestedPrice))}
                    className="px-2 py-1 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-mono font-semibold cursor-pointer"
                  >
                    Target ({formatMoney(selected.suggestedPrice)})
                  </button>
                  <button
                    onClick={() => setWhatIfPrice(String(Math.round(selected.item.price * 1.1)))}
                    className="px-2 py-1 rounded bg-white border border-[#DCE3DF] font-mono cursor-pointer"
                  >
                    +10%
                  </button>
                  <button
                    onClick={() => setWhatIfPrice(String(Math.round(selected.item.price * 0.9)))}
                    className="px-2 py-1 rounded bg-white border border-[#DCE3DF] font-mono cursor-pointer"
                  >
                    -10%
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="number"
                  min={1}
                  value={whatIfPrice}
                  onChange={(e) => setWhatIfPrice(e.target.value)}
                  placeholder={`Current: ${selected.item.price}`}
                  className="flex-1 min-w-[120px] h-9 px-3 rounded-lg border border-[#DCE3DF] bg-white font-mono text-sm"
                />
                <button
                  onClick={() => void handleApplyPriceToMenu(selected, activeSimPrice)}
                  disabled={activeSimPrice === selected.item.price}
                  className="h-9 px-3.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] disabled:opacity-40 cursor-pointer"
                >
                  Apply Price to Menu
                </button>
              </div>
            </div>

            {/* Ingredient Breakdown */}
            <div className="space-y-2">
              <h5 className="font-display text-xs font-bold uppercase tracking-wider text-[#4B5B54]">
                Ingredient Bill of Materials ({selected.ingredients.length})
              </h5>
              <div className="border border-[#DCE3DF] rounded-xl overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead className="bg-[#EFF4F1] text-[#4B5B54]">
                    <tr>
                      <th className="px-3 py-2 text-left border-b border-[#DCE3DF]">Ingredient</th>
                      <th className="px-2 py-2 text-right border-b border-[#DCE3DF]">Unit Cost</th>
                      <th className="px-2 py-2 text-right border-b border-[#DCE3DF]">Qty / Plate</th>
                      <th className="px-2 py-2 text-right border-b border-[#DCE3DF]">Line Cost</th>
                      <th className="px-2 py-2 text-right border-b border-[#DCE3DF]">Share</th>
                      <th className="px-2 py-2 border-b border-[#DCE3DF]" />
                    </tr>
                  </thead>
                  <tbody>
                    {selected.ingredients.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-[#6D7D76]">
                          No ingredients mapped yet. Add ingredients below to compute live food cost %.
                        </td>
                      </tr>
                    ) : (
                      selected.ingredients.map((ing) => (
                        <tr key={ing.recipeId} className="border-b last:border-b-0 border-[#DCE3DF]">
                          <td className="px-3 py-2">
                            <p className="font-medium text-[#121A16]">{ing.name}</p>
                            <p className="font-mono text-[10px] text-[#6D7D76]">{ing.sku} · {ing.unit}</p>
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#6D7D76]">
                            {formatMoney(ing.unitCost)}
                          </td>
                          <td className="px-2 py-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              min="0.001"
                              defaultValue={ing.qty}
                              onBlur={(e) => {
                                const val = Number(e.target.value);
                                if (Number.isFinite(val) && val > 0 && val !== ing.qty) {
                                  void saveRecipe({
                                    id: ing.recipeId,
                                    menuSku: selected.item.sku,
                                    ingredientSku: ing.sku,
                                    qtyPerServing: val,
                                  });
                                }
                              }}
                              className="w-16 h-7 px-1.5 rounded border border-[#DCE3DF] text-right font-mono tabular-nums"
                            />
                          </td>
                          <td className="px-2 py-2 text-right font-mono font-semibold tabular-nums text-[#121A16]">
                            {formatMoney(ing.lineCost)}
                          </td>
                          <td className="px-2 py-2 text-right font-mono tabular-nums text-[#6D7D76]">
                            {ing.sharePct.toFixed(0)}%
                          </td>
                          <td className="px-2 py-2 text-center">
                            <button
                              onClick={() => void deleteRecipe(ing.recipeId)}
                              className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                              title="Remove ingredient"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Add Ingredient Row */}
              <form onSubmit={(e) => void handleAddIngredient(e)} className="flex flex-wrap items-center gap-2 pt-2 text-xs">
                <select
                  value={addIngSku || kitchenInventory[0]?.sku || ''}
                  onChange={(e) => setAddIngSku(e.target.value)}
                  className="flex-1 min-w-[160px] h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white"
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
                  min="0.001"
                  value={addIngQty}
                  onChange={(e) => setAddIngQty(e.target.value)}
                  placeholder="Qty"
                  className="w-20 h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono text-right"
                />
                <span className="font-mono text-[11px] text-[#6D7D76] min-w-[70px] text-right">
                  ≈ {formatMoney(previewAddCost)}
                </span>
                <button
                  type="submit"
                  className="h-9 px-3 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center gap-1 hover:bg-[#065F46] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
