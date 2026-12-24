import { useEffect, useRef, useState } from 'react';
import { CloudUpload, Download, Save, ShieldCheck, Upload, Wifi } from 'lucide-react';
import QRCode from 'qrcode';
import { useRestaurant } from '../context/RestaurantContext';
import { useHotel } from '../context/HotelContext';
import { downloadDatabaseBackup, importDatabaseJson } from '../firebase';
import { ServerOpsPanel } from './ServerOpsPanel';
import { exportRestaurantWorkbook } from '../utils/excelEngine';
import {
  adToBs,
  buildWifiQrPayload,
  getBsFiscalYear,
  isValidPanNumber,
  NEPAL_PRESET_SETTINGS,
} from '../utils/nepal';
import { STARTER_MENU } from '../data/starterWorkbook';
import type { PropertyMode, RestaurantSettings, TaxRegMode, VoiceLang } from '../types';

export function SettingsHubView() {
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
    saveSettings,
    saveMenuItem,
    seedStarterWorkbook,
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

  const [tab, setTab] = useState<'org' | 'nepal' | 'payments' | 'receipts' | 'backup'>('org');
  const [draft, setDraft] = useState<RestaurantSettings>(settings);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [wifiQrUrl, setWifiQrUrl] = useState('');

  useEffect(() => {
    setDraft(settings);
  }, [settings]);

  useEffect(() => {
    const payload = (draft.fonepayQrData || '').trim();
    if (!payload) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(payload, { width: 180, margin: 1 })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [draft.fonepayQrData]);

  useEffect(() => {
    const ssid = (draft.wifiSsid || '').trim();
    if (!ssid) {
      setWifiQrUrl('');
      return;
    }
    const payload = buildWifiQrPayload(ssid, draft.wifiPassword || '', draft.wifiEncryption || 'WPA');
    QRCode.toDataURL(payload, { width: 160, margin: 1 })
      .then((url) => setWifiQrUrl(url))
      .catch(() => setWifiQrUrl(''));
  }, [draft.wifiSsid, draft.wifiPassword, draft.wifiEncryption]);

  const setField = <K extends keyof RestaurantSettings>(key: K, value: RestaurantSettings[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const applyNepalPreset = async () => {
    const next: RestaurantSettings = {
      ...draft,
      ...NEPAL_PRESET_SETTINGS,
      fiscalYear: getBsFiscalYear(),
    };
    setDraft(next);
    await saveSettings(next);
    notify('Applied Nepal defaults: रू NPR, 13% VAT Inclusive, Service Charge OFF, BS Dual Dates.');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (draft.taxId && draft.countryPreset === 'NP' && !isValidPanNumber(draft.taxId)) {
      notify('Nepal PAN/VAT number must be exactly 9 digits.', 'amber');
      return;
    }
    const cleanPin = (draft.managerPin || '1234').replace(/\D/g, '');
    if (cleanPin.length < 4 || cleanPin.length > 6) {
      notify('Manager PIN must be 4 to 6 digits.', 'amber');
      return;
    }
    await saveSettings({ ...draft, managerPin: cleanPin });
  };

  const handleExportFull = () => {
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
      settings: draft,
    });
    notify('Exported 29-sheet unified Restaurant + Hotel Excel workbook (.xlsx).');
  };

  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handleRestoreJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const text = await file.text();
      const count = importDatabaseJson(text);
      notify(`Restored full database backup (${count} collections).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Restore failed.', 'crimson');
    } finally {
      if (restoreInputRef.current) restoreInputRef.current.value = '';
    }
  };

  const cbmsInvoices = orders.filter((o) => o.status !== 'cancelled');

  const handleExportCbmsQueue = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      bsDate: adToBs(new Date()).iso,
      fiscalYear: draft.fiscalYear || getBsFiscalYear(),
      sellerPan: draft.taxId || '',
      note: 'Local staging queue prepared for IRD CBMS format review. Not transmitted to live IRD servers.',
      invoices: cbmsInvoices.map((o) => ({
        invoiceNo: o.fiscalInvoiceNo || `${draft.invoicePrefix || 'INV-'}${o.orderNumber}`,
        bsDate: o.bsDate || adToBs(o.createdAt).iso,
        buyerPan: o.customerPan || '',
        subtotal: o.subtotal,
        discount: o.discount,
        taxableAmount: o.taxableAmount ?? 0,
        exemptAmount: o.exemptAmount ?? 0,
        vat: o.tax,
        total: o.total,
        paymentMethod: o.paymentMethod,
        printCount: o.printCount ?? 0,
        cbmsStatus: o.cbmsStatus || 'local_ready',
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ird_cbms_queue_${adToBs(new Date()).iso}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported CBMS invoice staging queue JSON.');
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Organization Settings</h2>
          <p className="text-sm text-[#4B5B54]">
            Nepal fiscal compliance, 9-digit PAN/VAT, Guest Wi-Fi QR, Manager PIN, merchant QRs, and 22-sheet backups.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void applyNepalPreset()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#047857] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#047857] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          Apply Nepal Defaults (NPR · 13% VAT Incl. · No SC)
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[#DCE3DF] pb-3">
        {(
          [
            ['org', 'Organization & Wi-Fi'],
            ['nepal', 'Nepal & Tax Compliance'],
            ['payments', 'Digital Payments & QR'],
            ['receipts', 'Invoices, Loyalty & PIN'],
            ['backup', 'CBMS Queue & Backup'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
              tab === id
                ? 'bg-[#047857] text-white'
                : 'bg-white border border-[#DCE3DF] text-[#4B5B54] hover:text-[#121A16]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'backup' ? (
        <div className="space-y-5 text-xs">
          <ServerOpsPanel />

          <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 space-y-5">
            <div>
              <h3 className="font-display text-base font-bold text-[#121A16] mb-1">Full 22-Sheet Nepal IRD Excel Workbook</h3>
              <p className="text-[#4B5B54] mb-4">
                Exports all operational ledgers plus official <span className="font-medium text-[#121A16]">IRD Sales Register (विक्री खाता)</span>, <span className="font-medium text-[#121A16]">IRD Purchase Register (खरिद खाता)</span>, and <span className="font-medium text-[#121A16]">Credit Notes</span>.
              </p>
              <button
                onClick={handleExportFull}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Export 22-Sheet Backup (.xlsx)
              </button>
            </div>

            <div className="pt-5 border-t border-[#DCE3DF]">
              <h3 className="font-display text-base font-bold text-[#121A16] mb-1">Full JSON Database Backup</h3>
              <p className="text-[#4B5B54] mb-4">
                Complete snapshot of every collection — orders, khata ledger, KYC records, reservations, settings and more. Use this to move data to another device or recover from a mistake.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => downloadDatabaseBackup()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download JSON Backup
                </button>
                <button
                  onClick={() => restoreInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#DCE3DF] bg-white text-[#121A16] font-semibold hover:bg-[#EFF4F1] cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-[#047857]" />
                  Restore JSON Backup
                </button>
                <input
                  ref={restoreInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleRestoreJson(e.target.files?.[0])}
                />
              </div>
            </div>

            <div className="pt-5 border-t border-[#DCE3DF]">
              <h3 className="font-display text-base font-bold text-[#121A16] mb-1">Restore Starter Organization Data</h3>
              <p className="text-[#4B5B54] mb-4">
                Initialize or restore sample menu dishes, modifiers, recipes, suppliers, purchase orders, customers, coupons, and frontpage settings in local browser storage.
              </p>
              <button
                onClick={() => void seedStarterWorkbook()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#DCE3DF] bg-white text-[#121A16] font-semibold hover:bg-[#EFF4F1] cursor-pointer"
              >
                <CloudUpload className="w-4 h-4 text-[#047857]" />
                Restore Starter Data Locally
              </button>
            </div>
          </div>

          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#DCE3DF] bg-[#F6F8F7] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-display text-sm font-bold text-[#121A16]">
                  IRD CBMS Local Staging Queue ({cbmsInvoices.length})
                </h3>
                <p className="text-[11px] text-[#6D7D76]">
                  Staging export only — live IRD CBMS submission requires official vendor enlistment and server credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={handleExportCbmsQueue}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#121A16] hover:bg-[#EFF4F1] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#047857]" />
                Export JSON Queue
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#EFF4F1] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">Invoice #</th>
                    <th className="text-left px-4 py-2.5 font-medium">BS Date</th>
                    <th className="text-left px-4 py-2.5 font-medium">Buyer PAN</th>
                    <th className="text-right px-4 py-2.5 font-medium">Total</th>
                    <th className="text-right px-4 py-2.5 font-medium">Prints</th>
                    <th className="text-left px-4 py-2.5 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {cbmsInvoices.slice(0, 20).map((o) => (
                    <tr key={o.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-4 py-2 font-mono font-semibold text-[#121A16]">
                        {o.fiscalInvoiceNo || `${draft.invoicePrefix || 'INV-'}${o.orderNumber}`}
                      </td>
                      <td className="px-4 py-2 font-mono text-[#6D7D76]">
                        {o.bsDate || adToBs(o.createdAt).iso}
                      </td>
                      <td className="px-4 py-2 font-mono text-[#6D7D76]">{o.customerPan || '—'}</td>
                      <td className="px-4 py-2 font-mono text-right tabular-nums">{o.total.toFixed(2)}</td>
                      <td className="px-4 py-2 font-mono text-right tabular-nums">{o.printCount ?? 0}</td>
                      <td className="px-4 py-2 font-medium text-[#047857] capitalize">
                        {(o.cbmsStatus || 'local_ready').replace('_', ' ')}
                      </td>
                    </tr>
                  ))}
                  {cbmsInvoices.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center text-[#6D7D76]">
                        No invoices queued yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="space-y-5 text-xs">
          {tab === 'org' && (
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 space-y-5">
              <div className="space-y-4">
                <h3 className="font-display text-base font-bold text-[#121A16]">General Information</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Restaurant / Organization Name *</label>
                    <input
                      type="text"
                      required
                      value={draft.restaurantName}
                      onChange={(e) => setField('restaurantName', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block font-medium text-[#4B5B54]">Currency Symbol *</label>
                      <button
                        type="button"
                        onClick={() => {
                          setField('currencySymbol', 'रू ');
                          setField('currencyFormat', 'nepali');
                          setField('taxLabel', 'VAT');
                          setField('taxRate', 0.13);
                        }}
                        className="text-[11px] font-semibold text-[#047857] hover:underline cursor-pointer"
                      >
                        Default NPR (रू)
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={draft.currencySymbol}
                      onChange={(e) => setField('currencySymbol', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2 p-3.5 rounded-lg bg-[#ECFDF5]/60 border border-[#A7F3D0] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#121A16] text-xs">
                        Realistic NPR Menu &amp; Nepali Dishes · नेपाली मेनु र मूल्य सेटअप
                      </p>
                      <p className="text-[11px] text-[#4B5B54]">
                        Syncs all 18 dishes (including Steam Momo, Dal Bhat Thali, Masala Chiya, Sel Roti &amp; combos) with NPR pricing and photography.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        for (const item of STARTER_MENU) {
                          await saveMenuItem(item);
                        }
                        notify('Synced 18 NPR menu items & Nepali dishes / नेपाली मेनु र मूल्य अपडेट भयो');
                      }}
                      className="px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer shrink-0"
                    >
                      Apply NPR Menu (18 Items)
                    </button>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#4B5B54] mb-1">Physical Address *</label>
                    <input
                      type="text"
                      required
                      value={draft.address}
                      onChange={(e) => setField('address', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Operating Hours</label>
                    <input
                      type="text"
                      value={draft.hours}
                      onChange={(e) => setField('hours', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={draft.phone || ''}
                      onChange={(e) => setField('phone', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Contact Email</label>
                    <input
                      type="email"
                      value={draft.email || ''}
                      onChange={(e) => setField('email', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-[#4B5B54] mb-1">UI Language</label>
                      <select
                        value={draft.uiLang || 'en'}
                        onChange={(e) => setField('uiLang', e.target.value as 'en' | 'ne')}
                        className="w-full h-10 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                      >
                        <option value="en">English</option>
                        <option value="ne">नेपाली</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-[#4B5B54] mb-1">Voice Alerts</label>
                      <select
                        value={draft.voiceLang || 'en-US'}
                        onChange={(e) => setField('voiceLang', e.target.value as VoiceLang)}
                        className="w-full h-10 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                      >
                        <option value="en-US">English</option>
                        <option value="ne-NP">Nepali (ne-NP)</option>
                      </select>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#DCE3DF] space-y-4">
                <div>
                  <h4 className="font-display text-sm font-bold text-[#121A16]">Property Mode &amp; Hotel Hours</h4>
                  <p className="text-[11px] text-[#6D7D76]">
                    Switch between Restaurant Only, Hotel Only, or combined Hotel + Restaurant PMS with shared POS &amp; KDS.
                  </p>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Property Mode</label>
                    <select
                      value={draft.propertyMode || 'both'}
                      onChange={(e) => setField('propertyMode', e.target.value as PropertyMode)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    >
                      <option value="both">Hotel + Restaurant</option>
                      <option value="restaurant">Restaurant Only</option>
                      <option value="hotel">Hotel Only</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Standard Check-In Time</label>
                    <input
                      type="time"
                      value={draft.checkInTime || '14:00'}
                      onChange={(e) => setField('checkInTime', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Standard Check-Out Time</label>
                    <input
                      type="time"
                      value={draft.checkOutTime || '12:00'}
                      onChange={(e) => setField('checkOutTime', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#DCE3DF] space-y-4">
                <div className="flex items-center gap-2">
                  <Wifi className="w-4 h-4 text-[#047857]" />
                  <div>
                    <h4 className="font-display text-sm font-bold text-[#121A16]">Guest Wi-Fi Credentials for Table Tent Cards</h4>
                    <p className="text-[11px] text-[#6D7D76]">
                      Synced to Firestore and automatically embedded as a scannable auto-connect Wi-Fi QR on every Table Tent Card.
                    </p>
                  </div>
                </div>
                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Wi-Fi Network Name (SSID)</label>
                    <input
                      type="text"
                      value={draft.wifiSsid || ''}
                      onChange={(e) => setField('wifiSsid', e.target.value)}
                      placeholder="e.g. Greenleaf_Guest"
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Wi-Fi Password</label>
                    <input
                      type="text"
                      value={draft.wifiPassword || ''}
                      onChange={(e) => setField('wifiPassword', e.target.value)}
                      placeholder="e.g. bistro2083"
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Security Type</label>
                    <select
                      value={draft.wifiEncryption || 'WPA'}
                      onChange={(e) => setField('wifiEncryption', e.target.value as 'WPA' | 'WEP' | 'nopass')}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    >
                      <option value="WPA">WPA / WPA2 / WPA3</option>
                      <option value="WEP">WEP</option>
                      <option value="nopass">Open (No Password)</option>
                    </select>
                  </div>
                </div>
                {wifiQrUrl && (
                  <div className="flex items-center gap-3 p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF]">
                    <img src={wifiQrUrl} alt="Guest Wi-Fi QR Preview" className="w-16 h-16 rounded border border-[#DCE3DF] bg-white p-1" />
                    <div className="text-[11px] text-[#4B5B54]">
                      <p className="font-semibold text-[#121A16]">Auto-Connect Wi-Fi QR Ready</p>
                      <p>SSID: <span className="font-mono text-[#121A16]">{draft.wifiSsid}</span></p>
                      {draft.wifiEncryption !== 'nopass' && draft.wifiPassword && (
                        <p>Password: <span className="font-mono text-[#121A16]">{draft.wifiPassword}</span></p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'nepal' && (
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#121A16]">Nepal IRD Compliance &amp; Taxation</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">9-Digit PAN / VAT Number *</label>
                  <input
                    type="text"
                    maxLength={9}
                    value={draft.taxId || ''}
                    onChange={(e) => setField('taxId', e.target.value.replace(/\D/g, '').slice(0, 9))}
                    placeholder="601234567"
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                  <p className="text-[10px] text-[#6D7D76] mt-1">Exact 9 digits required for IRD sales and purchase registers.</p>
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Tax Registration Mode</label>
                  <select
                    value={draft.taxRegMode || 'vat'}
                    onChange={(e) => setField('taxRegMode', e.target.value as TaxRegMode)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  >
                    <option value="vat">VAT Registered (13%)</option>
                    <option value="pan">PAN Registered (Non-VAT)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Tax Rate (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step="0.5"
                    value={Number(((draft.taxRate ?? 0.13) * 100).toFixed(2))}
                    onChange={(e) => setField('taxRate', Math.max(0, Math.min(0.5, Number(e.target.value) / 100)))}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Fiscal Year (e.g. 2083/84)</label>
                  <input
                    type="text"
                    value={draft.fiscalYear || '2083/84'}
                    onChange={(e) => setField('fiscalYear', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Currency Grouping</label>
                  <select
                    value={draft.currencyFormat || 'nepali'}
                    onChange={(e) => setField('currencyFormat', e.target.value as 'western' | 'nepali')}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  >
                    <option value="nepali">Nepali Lakh/Crore (1,25,000.00)</option>
                    <option value="western">Western (125,000.00)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Tax Computation Mode</label>
                  <div className="flex items-center gap-4 h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]">
                    <label className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.taxInclusive ?? true}
                        onChange={(e) => setField('taxInclusive', e.target.checked)}
                        className="rounded text-[#047857]"
                      />
                      <span>Tax-Inclusive Pricing (मूल्य करसहित)</span>
                    </label>
                  </div>
                </div>
                <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.allowAbbreviatedInvoice ?? true}
                    onChange={(e) => setField('allowAbbreviatedInvoice', e.target.checked)}
                    className="rounded text-[#047857]"
                  />
                  <span>Allow Abbreviated Tax Invoice (up to रू 10,000)</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.showBsDates ?? true}
                    onChange={(e) => setField('showBsDates', e.target.checked)}
                    className="rounded text-[#047857]"
                  />
                  <span>Display Dual Bikram Sambat (BS) + AD Dates</span>
                </label>
                <label className="flex items-center gap-2.5 p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.serviceChargeEnabled ?? false}
                    onChange={(e) => setField('serviceChargeEnabled', e.target.checked)}
                    className="rounded text-[#047857]"
                  />
                  <span>Enable Service Charge (default OFF per Nepal rule)</span>
                </label>
                {draft.serviceChargeEnabled && (
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Service Charge Rate (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={25}
                      step="0.5"
                      value={Number(((draft.serviceChargeRate ?? 0) * 100).toFixed(2))}
                      onChange={(e) => setField('serviceChargeRate', Math.max(0, Math.min(0.25, Number(e.target.value) / 100)))}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Foodmandu Commission (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={draft.foodmanduCommissionPct ?? 20}
                    onChange={(e) => setField('foodmanduCommissionPct', Number(e.target.value) || 0)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Pathao Food Commission (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    value={draft.pathaoCommissionPct ?? 18}
                    onChange={(e) => setField('pathaoCommissionPct', Number(e.target.value) || 0)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                </div>
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 space-y-4">
              <h3 className="font-display text-base font-bold text-[#121A16]">Merchant QRs &amp; Digital Wallets</h3>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Fonepay Merchant Label</label>
                  <input
                    type="text"
                    value={draft.fonepayLabel || ''}
                    onChange={(e) => setField('fonepayLabel', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Fonepay QR Raw Payload / String</label>
                  <input
                    type="text"
                    value={draft.fonepayQrData || ''}
                    onChange={(e) => setField('fonepayQrData', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">eSewa Mobile ID</label>
                  <input
                    type="text"
                    value={draft.esewaId || ''}
                    onChange={(e) => setField('esewaId', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Khalti Mobile ID</label>
                  <input
                    type="text"
                    value={draft.khaltiId || ''}
                    onChange={(e) => setField('khaltiId', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-[#4B5B54] mb-1">Bank Account &amp; Routing Info</label>
                  <input
                    type="text"
                    value={draft.bankAccountInfo || ''}
                    onChange={(e) => setField('bankAccountInfo', e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  />
                </div>
              </div>

              {qrDataUrl && (
                <div className="pt-4 flex items-center gap-4 border-t border-[#DCE3DF]">
                  <img src={qrDataUrl} alt="Preview Fonepay QR" className="w-24 h-24 rounded-lg border border-[#DCE3DF] p-1.5 bg-white" />
                  <div>
                    <p className="font-semibold text-[#121A16]">Fonepay QR Code Live Preview</p>
                    <p className="text-[#6D7D76]">Scannable directly from POS and customer bills.</p>
                  </div>
                </div>
              )}
            </div>
          )}

          {tab === 'receipts' && (
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-6 space-y-5">
              <div className="space-y-4">
                <h3 className="font-display text-base font-bold text-[#121A16]">Invoices, Feedback QR &amp; Loyalty</h3>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Invoice Prefix</label>
                    <input
                      type="text"
                      value={draft.invoicePrefix || 'INV-'}
                      onChange={(e) => setField('invoicePrefix', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Purchase Order Prefix</label>
                    <input
                      type="text"
                      value={draft.poPrefix || 'PO-'}
                      onChange={(e) => setField('poPrefix', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Loyalty Points Earned (per NPR 1)</label>
                    <input
                      type="number"
                      min={0}
                      max={10}
                      step="0.01"
                      value={draft.loyaltyPointsPerUnit ?? 0.05}
                      onChange={(e) => setField('loyaltyPointsPerUnit', Number(e.target.value) || 0)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Redemption Value (NPR per 1 point)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      value={draft.loyaltyPointValue ?? 1}
                      onChange={(e) => setField('loyaltyPointValue', Number(e.target.value) || 0)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="inline-flex items-center gap-2 font-medium text-[#121A16] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.loyaltyEnabled !== false}
                        onChange={(e) => setField('loyaltyEnabled', e.target.checked)}
                        className="rounded border-[#C3CEC8] text-[#047857]"
                      />
                      Enable Customer Loyalty Tiers (Bronze / Silver / Gold / Platinum) on POS &amp; QR Orders
                    </label>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#4B5B54] mb-1">Receipt Feedback QR URL (optional override)</label>
                    <input
                      type="text"
                      value={draft.feedbackUrl || ''}
                      onChange={(e) => setField('feedbackUrl', e.target.value)}
                      placeholder="Leave empty to use built-in survey (/?mode=feedback)"
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono text-[11px]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-medium text-[#4B5B54] mb-1">Receipt Footer Note (English / Nepali)</label>
                    <textarea
                      rows={2}
                      value={draft.receiptFooter || ''}
                      onChange={(e) => setField('receiptFooter', e.target.value)}
                      className="w-full p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-5 border-t border-[#DCE3DF] space-y-4">
                <h4 className="font-display text-sm font-bold text-[#121A16]">Manager PIN Security Overrides</h4>
                <div className="grid sm:grid-cols-3 gap-4 items-center">
                  <div>
                    <label className="block font-medium text-[#4B5B54] mb-1">Manager PIN (4–6 digits)</label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={draft.managerPin || '1234'}
                      onChange={(e) => setField('managerPin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono tracking-widest"
                    />
                  </div>
                  <label className="flex items-center gap-2 p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] cursor-pointer mt-5 sm:mt-0">
                    <input
                      type="checkbox"
                      checked={draft.pinRequireDiscount ?? true}
                      onChange={(e) => setField('pinRequireDiscount', e.target.checked)}
                      className="rounded text-[#047857]"
                    />
                    <span>Require PIN for Discounts</span>
                  </label>
                  <label className="flex items-center gap-2 p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.pinRequireVoid ?? true}
                      onChange={(e) => setField('pinRequireVoid', e.target.checked)}
                      className="rounded text-[#047857]"
                    />
                    <span>Require PIN for Voids / Cancels</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              <Save className="w-4 h-4" />
              Save Settings
            </button>
          </div>
        </form>
      )}
    </div>
  );
}