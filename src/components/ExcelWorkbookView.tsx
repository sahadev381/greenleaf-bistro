import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { useHotel } from '../context/HotelContext';
import { RecipeCostingCalculator } from './RecipeCostingCalculator';
import {
  KITCHEN_STATIONS,
  MENU_CATEGORIES,
  TABLE_ZONES,
  type CouponCode,
  type DiningTable,
  type InventoryItem,
  type KitchenStation,
  type MenuCategory,
  type MenuItem,
  type ModifierOption,
  type RecipeMapping,
  type RestaurantSettings,
  type TableStatus,
  type TableZone,
} from '../types';
import {
  exportRestaurantWorkbook,
  type ImportedWorkbookPreview,
  parseRestaurantWorkbook,
} from '../utils/excelEngine';

type SheetTab =
  | 'Menu'
  | 'Modifiers'
  | 'Orders'
  | 'Inventory'
  | 'Recipes'
  | 'Recipe Costing'
  | 'Tables'
  | 'Coupons'
  | 'Daily Sales'
  | 'Hotel Rooms'
  | 'Reservations'
  | 'Night Audits'
  | 'Settings';

const SHEET_TABS: SheetTab[] = [
  'Menu',
  'Modifiers',
  'Orders',
  'Inventory',
  'Recipes',
  'Recipe Costing',
  'Tables',
  'Coupons',
  'Daily Sales',
  'Hotel Rooms',
  'Reservations',
  'Night Audits',
  'Settings',
];

function colLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

export function ExcelWorkbookView() {
  const {
    settings,
    menu,
    modifiers,
    orders,
    inventory,
    recipes,
    expenses,
    shifts,
    tables,
    coupons,
    suppliers,
    purchases,
    customers,
    creditNotes,
    wastageLogs,
    auditLogs,
    staffAttendance,
    staffAdvances,
    branches,
    isStaffAuthorized,
    usingPreviewCatalog,
    formatMoney,
    seedStarterWorkbook,
    applyImportedWorkbook,
    saveSettings,
    saveMenuItem,
    deleteMenuItem,
    saveModifier,
    deleteModifier,
    saveRecipe,
    deleteRecipe,
    saveInventoryItem,
    deleteInventoryItem,
    saveCoupon,
    deleteCoupon,
    saveTable,
    deleteTable,
    notify,
  } = useRestaurant();
  const {
    roomTypes,
    rooms,
    reservations: hotelReservations,
    folioItems,
    nightAudits,
    banquets,
    kycRecords,
  } = useHotel();

  const [activeTab, setActiveTab] = useState<SheetTab>('Menu');
  const [selectedCell, setSelectedCell] = useState<{ ref: string; value: string }>({
    ref: 'Menu!A1',
    value: 'SKU — click any cell to edit inline and sync live',
  });
  const [importPreview, setImportPreview] = useState<ImportedWorkbookPreview | null>(null);
  const [importing, setImporting] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [draftSettings, setDraftSettings] = useState<RestaurantSettings>(settings);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dailySalesRows = useMemo(() => {
    const map = new Map<string, { date: string; orders: number; gross: number; discounts: number; tax: number; net: number }>();
    orders.forEach((o) => {
      if (o.status === 'cancelled') return;
      const date = o.createdAt.toISOString().slice(0, 10);
      const prev = map.get(date) || { date, orders: 0, gross: 0, discounts: 0, tax: 0, net: 0 };
      prev.orders += 1;
      prev.gross += o.subtotal;
      prev.discounts += o.discount;
      prev.tax += o.tax;
      prev.net += o.total;
      map.set(date, prev);
    });
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [orders]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseRestaurantWorkbook(file);
      setImportPreview(parsed);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to read Excel file.', 'crimson');
    } finally {
      e.target.value = '';
    }
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    try {
      await applyImportedWorkbook(importPreview);
      setImportPreview(null);
    } finally {
      setImporting(false);
    }
  };

  const handleAddRow = async () => {
    if (activeTab === 'Menu') {
      const n = menu.length + 1;
      const item: MenuItem = {
        id: `GL_NEW_${n}`,
        sku: `GL-NEW-${String(n).padStart(2, '0')}`,
        name: 'New Bistro Item',
        category: 'Brunch',
        station: 'Hot Kitchen',
        price: 12,
        cost: 3.5,
        stockQty: 20,
        available: true,
        description: 'Seasonal dish added via live Excel editor.',
        imageUrl: '',
        prepMinutes: 7,
      };
      await saveMenuItem(item);
      notify(`Added ${item.sku} to Menu.`);
    } else if (activeTab === 'Modifiers') {
      const n = modifiers.length + 1;
      const mod: ModifierOption = {
        id: `MOD_NEW_${n}`,
        code: `MOD-NEW-${String(n).padStart(2, '0')}`,
        group: 'Add-Ons',
        name: 'New Add-On',
        priceDelta: 1.5,
        costDelta: 0.4,
        selectionType: 'multi',
        categories: 'All',
        available: true,
      };
      await saveModifier(mod);
      notify(`Added ${mod.code} to Modifiers.`);
    } else if (activeTab === 'Recipes') {
      const r: RecipeMapping = {
        id: `RCP_NEW_${recipes.length + 1}`,
        menuSku: menu[0]?.sku || 'GL-BR-01',
        ingredientSku: inventory[0]?.sku || 'INV-AVO-01',
        qtyPerServing: 1,
      };
      await saveRecipe(r);
      notify('Added recipe mapping row.');
    } else if (activeTab === 'Inventory') {
      const n = inventory.length + 1;
      const inv: InventoryItem = {
        id: `INV_NEW_${n}`,
        sku: `INV-NEW-${String(n).padStart(2, '0')}`,
        ingredient: 'New Ingredient',
        category: 'Pantry',
        unit: 'kg',
        onHand: 10,
        reorderLevel: 4,
        unitCost: 3,
        supplier: 'Local Supplier',
      };
      await saveInventoryItem(inv);
      notify(`Added ${inv.sku} to Inventory.`);
    } else if (activeTab === 'Tables') {
      const nextNum = tables.reduce((m, t) => Math.max(m, t.number), 0) + 1;
      const tbl: DiningTable = {
        id: `TBL_${String(nextNum).padStart(2, '0')}`,
        number: nextNum,
        label: `Table ${String(nextNum).padStart(2, '0')}`,
        zone: 'Main Floor',
        seats: 4,
        status: 'available',
      };
      await saveTable(tbl);
      notify(`Added ${tbl.label} to Tables.`);
    } else if (activeTab === 'Coupons') {
      const code = `PROMO${coupons.length + 1}`;
      const c: CouponCode = {
        id: `CPN_${code}`,
        code,
        discountType: 'percent',
        value: 10,
        minSubtotal: 15,
        active: true,
        description: '10% off qualifying orders',
      };
      await saveCoupon(c);
      notify(`Added coupon ${code}.`);
    }
  };

  const canAddRow = ['Menu', 'Modifiers', 'Recipes', 'Inventory', 'Tables', 'Coupons'].includes(activeTab);

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            Live Excel Workbook
          </h2>
          <p className="text-sm text-[#4B5B54]">
            Manage Menu, Modifiers, Recipes, Inventory, Coupons, and Accounting Settings—synced two-way with real <span className="font-mono">.xlsx</span> files.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isStaffAuthorized && usingPreviewCatalog && (
            <button
              onClick={async () => {
                setSeeding(true);
                try {
                  await seedStarterWorkbook();
                } finally {
                  setSeeding(false);
                }
              }}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#047857] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#047857] hover:text-white cursor-pointer"
            >
              <CloudUpload className="w-4 h-4" />
              {seeding ? 'Syncing...' : 'Sync Starter to Cloud'}
            </button>
          )}

          <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" onChange={(e) => void handleFileChange(e)} className="hidden" />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium hover:bg-[#EFF4F1] cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            Import .xlsx
          </button>

          <button
            onClick={() => {
              exportRestaurantWorkbook({
                menu,
                modifiers,
                orders,
                inventory,
                recipes,
                expenses,
                shifts,
                tables,
                coupons,
                suppliers,
                purchases,
                customers,
                creditNotes,
                wastageLogs,
                auditLogs,
                staffAttendance,
                staffAdvances,
                branches,
                roomTypes,
                rooms,
                hotelReservations,
                folioItems,
                nightAudits,
                banquets,
                guestKyc: kycRecords,
                settings,
              });
              notify('Exported 29-sheet unified Restaurant + Hotel Excel workbook (.xlsx).');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-medium hover:bg-[#065F46] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export Full .xlsx
          </button>
        </div>
      </div>

      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden flex flex-col">
        {/* Formula Bar */}
        <div className="h-11 border-b border-[#DCE3DF] bg-[#F6F8F7] px-3 flex items-center gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#047857] font-semibold whitespace-nowrap shrink-0">
            <FileSpreadsheet className="w-4 h-4" />
            <span>{selectedCell.ref}</span>
          </div>
          <div className="h-5 w-px bg-[#DCE3DF]" />
          <span className="font-mono text-[#6D7D76] italic select-none">fx</span>
          <div className="flex-1 truncate font-mono text-[#121A16]">{selectedCell.value}</div>
          {canAddRow && (
            <button
              onClick={() => void handleAddRow()}
              className="inline-flex items-center gap-1 h-7 px-2.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] font-medium hover:bg-[#047857] hover:text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>
          )}
        </div>

        {/* Grid Viewport */}
        <div className="overflow-x-auto spreadsheet-grid max-h-[560px]">
          {activeTab === 'Menu' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="w-10 border-b border-r border-[#DCE3DF] py-2 font-mono font-normal">#</th>
                  {['SKU', 'Name', 'Category', 'Station', 'Price', 'Cost', 'Margin', 'Stock', 'Live', ''].map((l, i) => (
                    <th key={i} className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-left font-medium whitespace-nowrap">
                      <span className="font-mono text-[10px] text-[#6D7D76] mr-1">{colLetter(i)}</span>{l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {menu.map((item, idx) => {
                  const margin = item.price > 0 ? ((item.price - item.cost) / item.price) * 100 : 0;
                  return (
                    <tr key={item.id} className="hover:bg-[#F6F8F7]">
                      <td className="border-b border-r border-[#DCE3DF] bg-[#F6F8F7] text-center font-mono text-[#6D7D76] py-1.5">{idx + 1}</td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={item.sku} onFocus={() => setSelectedCell({ ref: `Menu!A${idx + 2}`, value: item.sku })} onBlur={(e) => e.target.value !== item.sku && void saveMenuItem({ ...item, sku: e.target.value })} className="w-28 px-2.5 py-2 font-mono bg-transparent focus:bg-[#ECFDF5] focus:outline-none" /></td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={item.name} onBlur={(e) => e.target.value !== item.name && void saveMenuItem({ ...item, name: e.target.value })} className="w-56 px-2.5 py-2 font-medium bg-transparent focus:bg-[#ECFDF5] focus:outline-none" /></td>
                      <td className="border-b border-r border-[#DCE3DF] p-0">
                        <select value={item.category} onChange={(e) => void saveMenuItem({ ...item, category: e.target.value as MenuCategory })} className="w-32 px-2 py-2 bg-transparent">
                          {MENU_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </td>
                      <td className="border-b border-r border-[#DCE3DF] p-0">
                        <select value={item.station} onChange={(e) => void saveMenuItem({ ...item, station: e.target.value as KitchenStation })} className="w-32 px-2 py-2 bg-transparent">
                          {KITCHEN_STATIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      </td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.25" defaultValue={item.price.toFixed(2)} onBlur={(e) => Number(e.target.value) !== item.price && void saveMenuItem({ ...item, price: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono tabular-nums bg-transparent focus:bg-[#ECFDF5] focus:outline-none" /></td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.25" defaultValue={item.cost.toFixed(2)} onBlur={(e) => Number(e.target.value) !== item.cost && void saveMenuItem({ ...item, cost: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono tabular-nums bg-transparent focus:bg-[#ECFDF5] focus:outline-none" /></td>
                      <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-right font-mono text-[#047857] tabular-nums">{margin.toFixed(1)}%</td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" defaultValue={item.stockQty} onBlur={(e) => Number(e.target.value) !== item.stockQty && void saveMenuItem({ ...item, stockQty: Number(e.target.value) })} className="w-16 px-2.5 py-2 text-right font-mono tabular-nums bg-transparent" /></td>
                      <td className="border-b border-r border-[#DCE3DF] px-2 text-center">
                        <button onClick={() => void saveMenuItem({ ...item, available: !item.available })} className={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${item.available ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FEF2F2] text-[#B91C1C]'}`}>
                          {item.available ? 'TRUE' : 'FALSE'}
                        </button>
                      </td>
                      <td className="border-b border-[#DCE3DF] px-2 text-center"><button onClick={() => void deleteMenuItem(item.id)} className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeTab === 'Modifiers' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="w-10 border-b border-r border-[#DCE3DF] py-2 font-mono font-normal">#</th>
                  {['Code', 'Group', 'Option Name', '+Price', '+Cost', 'Type', 'Categories', 'Live', ''].map((l, i) => (
                    <th key={i} className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-left font-medium whitespace-nowrap">
                      <span className="font-mono text-[10px] text-[#6D7D76] mr-1">{colLetter(i)}</span>{l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {modifiers.map((m, idx) => (
                  <tr key={m.id} className="hover:bg-[#F6F8F7]">
                    <td className="border-b border-r border-[#DCE3DF] bg-[#F6F8F7] text-center font-mono text-[#6D7D76] py-1.5">{idx + 1}</td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={m.code} onBlur={(e) => e.target.value !== m.code && void saveModifier({ ...m, code: e.target.value })} className="w-28 px-2.5 py-2 font-mono bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={m.group} onBlur={(e) => e.target.value !== m.group && void saveModifier({ ...m, group: e.target.value })} className="w-28 px-2.5 py-2 bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={m.name} onBlur={(e) => e.target.value !== m.name && void saveModifier({ ...m, name: e.target.value })} className="w-40 px-2.5 py-2 font-medium bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.25" defaultValue={m.priceDelta.toFixed(2)} onBlur={(e) => Number(e.target.value) !== m.priceDelta && void saveModifier({ ...m, priceDelta: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.05" defaultValue={m.costDelta.toFixed(2)} onBlur={(e) => Number(e.target.value) !== m.costDelta && void saveModifier({ ...m, costDelta: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0">
                      <select value={m.selectionType} onChange={(e) => void saveModifier({ ...m, selectionType: e.target.value as 'single' | 'multi' })} className="w-24 px-2 py-2 bg-transparent">
                        <option value="single">single</option>
                        <option value="multi">multi</option>
                      </select>
                    </td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={m.categories} onBlur={(e) => e.target.value !== m.categories && void saveModifier({ ...m, categories: e.target.value })} className="w-48 px-2.5 py-2 bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] px-2 text-center">
                      <button onClick={() => void saveModifier({ ...m, available: !m.available })} className={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${m.available ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FEF2F2] text-[#B91C1C]'}`}>
                        {m.available ? 'TRUE' : 'FALSE'}
                      </button>
                    </td>
                    <td className="border-b border-[#DCE3DF] px-2 text-center"><button onClick={() => void deleteModifier(m.id)} className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Recipes' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="w-10 border-b border-r border-[#DCE3DF] py-2 font-mono font-normal">#</th>
                  {['Menu SKU', 'Ingredient SKU', 'Qty Per Serving', ''].map((l, i) => (
                    <th key={i} className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-left font-medium whitespace-nowrap">
                      <span className="font-mono text-[10px] text-[#6D7D76] mr-1">{colLetter(i)}</span>{l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recipes.map((r, idx) => (
                  <tr key={r.id} className="hover:bg-[#F6F8F7]">
                    <td className="border-b border-r border-[#DCE3DF] bg-[#F6F8F7] text-center font-mono text-[#6D7D76] py-1.5">{idx + 1}</td>
                    <td className="border-b border-r border-[#DCE3DF] p-0">
                      <select value={r.menuSku} onChange={(e) => void saveRecipe({ ...r, menuSku: e.target.value })} className="w-56 px-2.5 py-2 font-mono bg-transparent">
                        {menu.map((m) => <option key={m.id} value={m.sku}>{m.sku} — {m.name}</option>)}
                      </select>
                    </td>
                    <td className="border-b border-r border-[#DCE3DF] p-0">
                      <select value={r.ingredientSku} onChange={(e) => void saveRecipe({ ...r, ingredientSku: e.target.value })} className="w-56 px-2.5 py-2 font-mono bg-transparent">
                        {inventory.map((i) => <option key={i.id} value={i.sku}>{i.sku} — {i.ingredient} ({i.unit})</option>)}
                      </select>
                    </td>
                    <td className="border-b border-r border-[#DCE3DF] p-0">
                      <input type="number" step="0.05" defaultValue={r.qtyPerServing} onBlur={(e) => Number(e.target.value) !== r.qtyPerServing && void saveRecipe({ ...r, qtyPerServing: Number(e.target.value) })} className="w-28 px-2.5 py-2 text-right font-mono tabular-nums bg-transparent" />
                    </td>
                    <td className="border-b border-[#DCE3DF] px-2 text-center"><button onClick={() => void deleteRecipe(r.id)} className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Recipe Costing' && <RecipeCostingCalculator />}

          {activeTab === 'Coupons' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="w-10 border-b border-r border-[#DCE3DF] py-2 font-mono font-normal">#</th>
                  {['Code', 'Type', 'Value', 'Min Subtotal', 'Description', 'Active', ''].map((l, i) => (
                    <th key={i} className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-left font-medium whitespace-nowrap">
                      <span className="font-mono text-[10px] text-[#6D7D76] mr-1">{colLetter(i)}</span>{l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {coupons.map((c, idx) => (
                  <tr key={c.id} className="hover:bg-[#F6F8F7]">
                    <td className="border-b border-r border-[#DCE3DF] bg-[#F6F8F7] text-center font-mono text-[#6D7D76] py-1.5">{idx + 1}</td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={c.code} onBlur={(e) => e.target.value !== c.code && void saveCoupon({ ...c, code: e.target.value.toUpperCase() })} className="w-32 px-2.5 py-2 font-mono font-semibold bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0">
                      <select value={c.discountType} onChange={(e) => void saveCoupon({ ...c, discountType: e.target.value as 'percent' | 'fixed' })} className="w-24 px-2 py-2 bg-transparent">
                        <option value="percent">percent</option>
                        <option value="fixed">fixed</option>
                      </select>
                    </td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.5" defaultValue={c.value} onBlur={(e) => Number(e.target.value) !== c.value && void saveCoupon({ ...c, value: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="1" defaultValue={c.minSubtotal} onBlur={(e) => Number(e.target.value) !== c.minSubtotal && void saveCoupon({ ...c, minSubtotal: Number(e.target.value) })} className="w-24 px-2.5 py-2 text-right font-mono bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={c.description} onBlur={(e) => e.target.value !== c.description && void saveCoupon({ ...c, description: e.target.value })} className="w-56 px-2.5 py-2 bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] px-2 text-center">
                      <button onClick={() => void saveCoupon({ ...c, active: !c.active })} className={`px-2 py-0.5 rounded font-mono text-[11px] cursor-pointer ${c.active ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FEF2F2] text-[#B91C1C]'}`}>
                        {c.active ? 'TRUE' : 'FALSE'}
                      </button>
                    </td>
                    <td className="border-b border-[#DCE3DF] px-2 text-center"><button onClick={() => void deleteCoupon(c.id)} className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Orders' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="w-10 border-b border-r border-[#DCE3DF] py-2 font-mono font-normal">#</th>
                  {['Order #', 'Source', 'Table', 'Items & Modifiers', 'Discount', 'Tip', 'Total', 'Status', 'Payment'].map((l, i) => (
                    <th key={i} className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-left font-medium whitespace-nowrap">{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.map((o, idx) => (
                  <tr key={o.id} className="hover:bg-[#F6F8F7]">
                    <td className="border-b border-r border-[#DCE3DF] bg-[#F6F8F7] text-center font-mono text-[#6D7D76] py-2">{idx + 1}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 font-mono font-semibold">#{o.orderNumber}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 font-mono">{o.source}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-center font-mono">{o.tableNumber ?? '—'}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 max-w-[300px] truncate">
                      {o.items.map((i) => `${i.qty}× ${i.name}${i.modifiers?.length ? ` (${i.modifiers.map((m) => m.name).join(', ')})` : ''}`).join('; ')}
                    </td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-right font-mono tabular-nums">{formatMoney(o.discount)}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-right font-mono tabular-nums">{formatMoney(o.tip ?? 0)}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-right font-mono font-semibold tabular-nums">{formatMoney(o.total)}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 capitalize text-[#047857] font-medium">{o.status}</td>
                    <td className="border-b border-[#DCE3DF] px-2.5 py-2 capitalize">{o.paymentStatus} ({o.paymentMethod})</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Inventory' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="w-10 border-b border-r border-[#DCE3DF] py-2 font-mono font-normal">#</th>
                  {['SKU', 'Ingredient', 'Unit', 'On Hand', 'Reorder', 'Unit Cost', 'Value', 'Status', 'Supplier', ''].map((l, i) => (
                    <th key={i} className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-left font-medium whitespace-nowrap">{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {inventory.map((inv, idx) => {
                  const low = inv.onHand <= inv.reorderLevel;
                  return (
                    <tr key={inv.id} className="hover:bg-[#F6F8F7]">
                      <td className="border-b border-r border-[#DCE3DF] bg-[#F6F8F7] text-center font-mono text-[#6D7D76] py-1.5">{idx + 1}</td>
                      <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 font-mono">{inv.sku}</td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={inv.ingredient} onBlur={(e) => e.target.value !== inv.ingredient && void saveInventoryItem({ ...inv, ingredient: e.target.value })} className="w-44 px-2.5 py-2 font-medium bg-transparent" /></td>
                      <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 font-mono">{inv.unit}</td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.5" defaultValue={inv.onHand} onBlur={(e) => Number(e.target.value) !== inv.onHand && void saveInventoryItem({ ...inv, onHand: Number(e.target.value) })} className={`w-20 px-2.5 py-2 text-right font-mono tabular-nums bg-transparent ${low ? 'text-[#B91C1C] font-semibold' : ''}`} /></td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.5" defaultValue={inv.reorderLevel} onBlur={(e) => Number(e.target.value) !== inv.reorderLevel && void saveInventoryItem({ ...inv, reorderLevel: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono tabular-nums bg-transparent" /></td>
                      <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" step="0.1" defaultValue={inv.unitCost.toFixed(2)} onBlur={(e) => Number(e.target.value) !== inv.unitCost && void saveInventoryItem({ ...inv, unitCost: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono tabular-nums bg-transparent" /></td>
                      <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-right font-mono tabular-nums">{formatMoney(inv.onHand * inv.unitCost)}</td>
                      <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-center font-mono font-semibold">{low ? <span className="text-[#B91C1C]">LOW</span> : <span className="text-[#047857]">OK</span>}</td>
                      <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2">{inv.supplier}</td>
                      <td className="border-b border-[#DCE3DF] px-2 text-center"><button onClick={() => void deleteInventoryItem(inv.id)} className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeTab === 'Tables' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="w-10 border-b border-r border-[#DCE3DF] py-2 font-mono font-normal">#</th>
                  {['Number', 'Label', 'Zone', 'Seats', 'Status', ''].map((l, i) => (
                    <th key={i} className="border-b border-r border-[#DCE3DF] px-2.5 py-2 text-left font-medium">{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tables.map((t, idx) => (
                  <tr key={t.id} className="hover:bg-[#F6F8F7]">
                    <td className="border-b border-r border-[#DCE3DF] bg-[#F6F8F7] text-center font-mono text-[#6D7D76] py-1.5">{idx + 1}</td>
                    <td className="border-b border-r border-[#DCE3DF] px-2.5 py-2 font-mono font-semibold">{t.number}</td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input defaultValue={t.label} onBlur={(e) => e.target.value !== t.label && void saveTable({ ...t, label: e.target.value })} className="w-36 px-2.5 py-2 bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0">
                      <select value={t.zone} onChange={(e) => void saveTable({ ...t, zone: e.target.value as TableZone })} className="w-32 px-2 py-2 bg-transparent">
                        {TABLE_ZONES.map((z) => <option key={z} value={z}>{z}</option>)}
                      </select>
                    </td>
                    <td className="border-b border-r border-[#DCE3DF] p-0"><input type="number" defaultValue={t.seats} onBlur={(e) => Number(e.target.value) !== t.seats && void saveTable({ ...t, seats: Number(e.target.value) })} className="w-20 px-2.5 py-2 text-right font-mono bg-transparent" /></td>
                    <td className="border-b border-r border-[#DCE3DF] p-0">
                      <select value={t.status} onChange={(e) => void saveTable({ ...t, status: e.target.value as TableStatus })} className="w-32 px-2 py-2 capitalize bg-transparent">
                        <option value="available">Available</option>
                        <option value="occupied">Occupied</option>
                        <option value="billing">Billing</option>
                        <option value="reserved">Reserved</option>
                      </select>
                    </td>
                    <td className="border-b border-[#DCE3DF] px-2 text-center"><button onClick={() => void deleteTable(t.id)} className="text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Daily Sales' && (
            <table className="w-full border-collapse text-xs">
              <thead className="sticky top-0 z-10 bg-[#EFF4F1] text-[#4B5B54]">
                <tr>
                  <th className="px-4 py-2.5 text-left border-b border-r border-[#DCE3DF]">Date</th>
                  <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">Orders</th>
                  <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">Gross</th>
                  <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">Discounts</th>
                  <th className="px-4 py-2.5 text-right border-b border-r border-[#DCE3DF]">{settings.taxLabel}</th>
                  <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Net Total</th>
                </tr>
              </thead>
              <tbody>
                {dailySalesRows.map((row) => (
                  <tr key={row.date} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-mono border-b border-r border-[#DCE3DF]">{row.date}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{row.orders}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(row.gross)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(row.discounts)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums border-b border-r border-[#DCE3DF]">{formatMoney(row.tax)}</td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-[#047857] tabular-nums border-b border-[#DCE3DF]">{formatMoney(row.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'Settings' && (
            <div className="p-6 max-w-lg space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-[#4B5B54] mb-1">Restaurant Name</label>
                <input value={draftSettings.restaurantName} onChange={(e) => setDraftSettings({ ...draftSettings, restaurantName: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]" />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#4B5B54] mb-1">Currency</label>
                  <select value={draftSettings.currencySymbol || 'रू '} onChange={(e) => setDraftSettings({ ...draftSettings, currencySymbol: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white font-mono">
                    <option value="रू ">रू  (NPR - Nepali Rupee)</option>
                    <option value="Rs.">Rs. (NPR/INR)</option>
                    <option value="$">$ (USD)</option>
                    <option value="€">€ (EUR)</option>
                    <option value="£">£ (GBP)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B5B54] mb-1">Tax Label</label>
                  <input value={draftSettings.taxLabel} onChange={(e) => setDraftSettings({ ...draftSettings, taxLabel: e.target.value })} placeholder="Tax / VAT / GST" className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#4B5B54] mb-1">Rate (%)</label>
                  <input type="number" step="0.5" value={(draftSettings.taxRate * 100).toFixed(2)} onChange={(e) => setDraftSettings({ ...draftSettings, taxRate: Math.max(0, Math.min(50, Number(e.target.value) || 0)) / 100 })} className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5B54] mb-1">Address</label>
                <input value={draftSettings.address} onChange={(e) => setDraftSettings({ ...draftSettings, address: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]" />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4B5B54] mb-1">Opening Hours</label>
                <input value={draftSettings.hours} onChange={(e) => setDraftSettings({ ...draftSettings, hours: e.target.value })} className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]" />
              </div>
              <button onClick={() => void saveSettings(draftSettings)} className="px-5 py-2.5 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer">
                Save Bistro Settings
              </button>
            </div>
          )}

          {activeTab === 'Hotel Rooms' && (
            <div className="p-4">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-3 py-2">Room</th>
                    <th className="text-left px-3 py-2">Floor</th>
                    <th className="text-left px-3 py-2">Wing</th>
                    <th className="text-left px-3 py-2">Type</th>
                    <th className="text-left px-3 py-2">Status</th>
                    <th className="text-left px-3 py-2">Housekeeper</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {rooms.map((rm) => (
                    <tr key={rm.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-3 py-2 font-mono font-bold">{rm.roomNumber}</td>
                      <td className="px-3 py-2 font-mono">{rm.floor}</td>
                      <td className="px-3 py-2">{rm.wing}</td>
                      <td className="px-3 py-2">{roomTypes.find((rt) => rt.id === rm.roomTypeId)?.name || rm.roomTypeId}</td>
                      <td className="px-3 py-2 capitalize font-medium text-[#047857]">{rm.status}</td>
                      <td className="px-3 py-2 text-[#6D7D76]">{rm.assignedStaffName || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'Reservations' && (
            <div className="p-4">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-3 py-2">Res #</th>
                    <th className="text-left px-3 py-2">Room</th>
                    <th className="text-left px-3 py-2">Guest</th>
                    <th className="text-left px-3 py-2">Dates</th>
                    <th className="text-left px-3 py-2">Plan</th>
                    <th className="text-right px-3 py-2">Rate/Night</th>
                    <th className="text-left px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {hotelReservations.map((res) => (
                    <tr key={res.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-3 py-2 font-mono">{res.reservationNo}</td>
                      <td className="px-3 py-2 font-mono font-bold">{res.roomNumber}</td>
                      <td className="px-3 py-2">{res.guestName}</td>
                      <td className="px-3 py-2 font-mono text-[#6D7D76]">{res.checkInDate} &rarr; {res.checkOutDate}</td>
                      <td className="px-3 py-2 font-mono">{res.mealPlan}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMoney(res.nightlyRateNpr)}</td>
                      <td className="px-3 py-2 capitalize font-medium text-[#047857]">{res.status.replace('_', ' ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === 'Night Audits' && (
            <div className="p-4">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-3 py-2">AD Date</th>
                    <th className="text-left px-3 py-2">BS Date</th>
                    <th className="text-right px-3 py-2">Occ %</th>
                    <th className="text-right px-3 py-2">ADR</th>
                    <th className="text-right px-3 py-2">RevPAR</th>
                    <th className="text-right px-3 py-2">Room Rev</th>
                    <th className="text-right px-3 py-2">POS Rev</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {nightAudits.map((na) => (
                    <tr key={na.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-3 py-2 font-mono">{na.businessDateAd}</td>
                      <td className="px-3 py-2 font-mono text-[#6D7D76]">{na.businessDateBs}</td>
                      <td className="px-3 py-2 text-right font-mono">{na.occupancyPct.toFixed(1)}%</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMoney(na.adr)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMoney(na.revpar)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMoney(na.roomRevenue)}</td>
                      <td className="px-3 py-2 text-right font-mono">{formatMoney(na.fbRevenue)}</td>
                    </tr>
                  ))}
                  {nightAudits.length === 0 && (
                    <tr><td colSpan={7} className="px-3 py-6 text-center text-[#6D7D76]">No night audits closed yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Bottom Worksheet Tab Strip */}
        <div className="border-t border-[#DCE3DF] bg-[#EFF4F1] px-2 py-1.5 flex items-center gap-1 overflow-x-auto">
          {SHEET_TABS.map((tab) => (
            <button
              key={tab}
              onClick={() => {
                setActiveTab(tab);
                setSelectedCell({ ref: `${tab}!A1`, value: `${tab} worksheet` });
                if (tab === 'Settings') setDraftSettings(settings);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab
                  ? 'bg-white text-[#047857] border border-[#DCE3DF] font-semibold'
                  : 'text-[#4B5B54] hover:text-[#121A16] hover:bg-white/60'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Import Preview Modal */}
      {importPreview && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="max-w-lg w-full bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16]">Confirm Excel Import</h3>
              <button onClick={() => setImportPreview(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4 text-sm">
              <p className="text-[#4B5B54]">
                Parsed <span className="font-mono font-medium text-[#121A16]">{importPreview.fileName}</span>:
              </p>
              <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
                <div className="p-2.5 rounded bg-[#F6F8F7] border border-[#DCE3DF]"><strong>{importPreview.menu.length}</strong> Menu</div>
                <div className="p-2.5 rounded bg-[#F6F8F7] border border-[#DCE3DF]"><strong>{importPreview.modifiers.length}</strong> Modifiers</div>
                <div className="p-2.5 rounded bg-[#F6F8F7] border border-[#DCE3DF]"><strong>{importPreview.recipes.length}</strong> Recipes</div>
                <div className="p-2.5 rounded bg-[#F6F8F7] border border-[#DCE3DF]"><strong>{importPreview.inventory.length}</strong> Inventory</div>
                <div className="p-2.5 rounded bg-[#F6F8F7] border border-[#DCE3DF]"><strong>{importPreview.expenses.length}</strong> Expenses</div>
                <div className="p-2.5 rounded bg-[#F6F8F7] border border-[#DCE3DF]"><strong>{importPreview.coupons.length}</strong> Coupons</div>
              </div>
              {importPreview.warnings.length > 0 && (
                <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309] max-h-24 overflow-y-auto">
                  <div className="flex items-center gap-1 font-semibold mb-1"><AlertCircle className="w-3.5 h-3.5" />Warnings</div>
                  {importPreview.warnings.slice(0, 5).map((w, i) => <p key={i}>{w}</p>)}
                </div>
              )}
            </div>
            <div className="px-6 py-4 bg-[#F6F8F7] border-t border-[#DCE3DF] flex justify-end gap-2">
              <button onClick={() => setImportPreview(null)} className="px-4 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium cursor-pointer">Cancel</button>
              <button onClick={() => void confirmImport()} disabled={importing} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold cursor-pointer">
                <Check className="w-3.5 h-3.5" />
                {importing ? 'Importing...' : 'Apply Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
