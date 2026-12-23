import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, deleteDoc, doc, limit, onSnapshot, orderBy, query } from '../firebase';
import QRCode from 'qrcode';
import {
  Calendar,
  Check,
  Download,
  ExternalLink,
  MessageSquareHeart,
  Printer,
  QrCode,
  Save,
  Star,
  Trash2,
  Wifi,
} from 'lucide-react';
import { db, toDateValue } from '../firebase';
import { useRestaurant } from '../context/RestaurantContext';
import { buildWifiQrPayload } from '../utils/nepal';
import { TABLE_ZONES, type AppView, type CustomerFeedback, type DiningTable, type TableStatus } from '../types';

interface QrStudioViewProps {
  onOpenTablePreview: (tableNumber: number) => void;
  onNavigate: (view: AppView) => void;
}

type StudioTab = 'tables' | 'tents' | 'reservations';

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

async function renderTentCardPng(params: {
  restaurantName: string;
  address: string;
  table: DiningTable;
  orderUrl: string;
  orderQrDataUrl: string;
  wifiSsid: string;
  wifiPassword: string;
  wifiEncryption: 'WPA' | 'WEP' | 'nopass';
  wifiQrDataUrl: string;
  tagline: string;
}): Promise<string> {
  const {
    restaurantName,
    address,
    table,
    orderUrl,
    orderQrDataUrl,
    wifiSsid,
    wifiPassword,
    wifiEncryption,
    wifiQrDataUrl,
    tagline,
  } = params;

  const canvas = document.createElement('canvas');
  const W = 1000;
  const H = 1420;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas not supported');

  // Background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, W, H);

  // Outer card frame
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 8;
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 36);
  ctx.stroke();

  // Top emerald header band
  ctx.fillStyle = '#047857';
  drawRoundedRect(ctx, 28, 28, W - 56, 230, 32);
  ctx.fill();
  ctx.fillRect(28, 200, W - 56, 58);

  // Restaurant Name
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = 'bold 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(restaurantName.slice(0, 28), W / 2, 128);

  ctx.fillStyle = '#A7F3D0';
  ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
  ctx.fillText(address.slice(0, 56), W / 2, 180);

  // Fold / Cut indicator near top center? Better subtle badge
  ctx.fillStyle = '#ECFDF5';
  drawRoundedRect(ctx, W / 2 - 200, 224, 400, 74, 37);
  ctx.fill();
  ctx.strokeStyle = '#047857';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = '#047857';
  ctx.font = 'bold 40px "JetBrains Mono", monospace';
  ctx.fillText(`TABLE ${table.number}`, W / 2, 275);

  ctx.fillStyle = '#4B5B54';
  ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
  ctx.fillText(`${table.label}  ·  ${table.zone}  ·  ${table.seats} Seats`, W / 2, 344);

  // Tagline
  ctx.fillStyle = '#121A16';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(tagline.slice(0, 52), W / 2, 400);

  // Order Menu QR Box
  const qrSize = 420;
  const qrX = (W - qrSize) / 2;
  const qrY = 432;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#DCE3DF';
  ctx.lineWidth = 4;
  drawRoundedRect(ctx, qrX - 24, qrY - 24, qrSize + 48, qrSize + 48, 28);
  ctx.fill();
  ctx.stroke();

  if (orderQrDataUrl) {
    const orderImg = await loadImage(orderQrDataUrl);
    ctx.drawImage(orderImg, qrX, qrY, qrSize, qrSize);
  }

  ctx.fillStyle = '#047857';
  ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('SCAN TO VIEW MENU & ORDER', W / 2, qrY + qrSize + 72);

  // Direct URL text
  ctx.fillStyle = '#6D7D76';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  const shortUrl = orderUrl.length > 62 ? `${orderUrl.slice(0, 62)}...` : orderUrl;
  ctx.fillText(shortUrl, W / 2, qrY + qrSize + 108);

  // Wi-Fi Section Divider
  ctx.strokeStyle = '#DCE3DF';
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(76, 1005);
  ctx.lineTo(W - 76, 1005);
  ctx.stroke();
  ctx.setLineDash([]);

  // Wi-Fi Card
  ctx.fillStyle = '#F6F8F7';
  ctx.strokeStyle = '#DCE3DF';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, 76, 1036, W - 152, 270, 24);
  ctx.fill();
  ctx.stroke();

  if (wifiSsid.trim() && wifiQrDataUrl) {
    const wifiImg = await loadImage(wifiQrDataUrl);
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, 108, 1066, 210, 210, 16);
    ctx.fill();
    ctx.drawImage(wifiImg, 120, 1078, 186, 186);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('FREE GUEST WI-FI', 356, 1110);

    ctx.fillStyle = '#4B5B54';
    ctx.font = '500 21px "DM Sans", system-ui, sans-serif';
    ctx.fillText('Scan QR to auto-connect or type:', 356, 1146);

    ctx.fillStyle = '#121A16';
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    ctx.fillText(`Network: ${wifiSsid.slice(0, 26)}`, 356, 1198);

    ctx.fillStyle = '#121A16';
    ctx.font = 'bold 24px "JetBrains Mono", monospace';
    const pwText = wifiEncryption === 'nopass' || !wifiPassword ? 'No Password (Open)' : wifiPassword.slice(0, 26);
    ctx.fillText(`Pass:    ${pwText}`, 356, 1244);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#4B5B54';
    ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('Add Guest Wi-Fi SSID in Settings to display Auto-Connect QR', W / 2, 1178);
  }

  // Bottom fold footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#6D7D76';
  ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
  ctx.fillText('धन्यवाद! Thank you for visiting · Scan above for instant service', W / 2, 1352);

  return canvas.toDataURL('image/png');
}

function triggerDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function QrStudioView({ onOpenTablePreview }: QrStudioViewProps) {
  const {
    settings,
    tables,
    reservations,
    isStaffAuthorized,
    saveSettings,
    updateTableStatus,
    updateReservationStatus,
    deleteReservation,
    notify,
  } = useRestaurant();

  const [tab, setTab] = useState<StudioTab>('tents');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [wifiQrUrl, setWifiQrUrl] = useState('');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [zoneFilter, setZoneFilter] = useState<string>('All');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);

  // Tent card customization (synced from settings with quick inline edit)
  const [wifiSsid, setWifiSsid] = useState(settings.wifiSsid || '');
  const [wifiPassword, setWifiPassword] = useState(settings.wifiPassword || '');
  const [wifiEncryption, setWifiEncryption] = useState<'WPA' | 'WEP' | 'nopass'>(
    settings.wifiEncryption || 'WPA'
  );
  const [tagline, setTagline] = useState('Scan to view menu, order & call staff');

  // Guest feedback state
  const [feedbackList, setFeedbackList] = useState<CustomerFeedback[]>([]);

  useEffect(() => {
    setWifiSsid(settings.wifiSsid || '');
    setWifiPassword(settings.wifiPassword || '');
    setWifiEncryption(settings.wifiEncryption || 'WPA');
  }, [settings.wifiSsid, settings.wifiPassword, settings.wifiEncryption]);

  const didInitSelection = useRef(false);
  useEffect(() => {
    if (!didInitSelection.current && tables.length > 0) {
      didInitSelection.current = true;
      setSelectedIds(tables.map((t) => t.id));
    }
  }, [tables]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    let active = true;
    const buildAll = async () => {
      const next: Record<string, string> = {};
      for (const tbl of tables) {
        const url = `${origin}/?mode=table&t=${tbl.number}`;
        try {
          next[tbl.id] = await QRCode.toDataURL(url, {
            width: 360,
            margin: 1,
            color: { dark: '#121A16', light: '#FFFFFF' },
          });
        } catch {
          // ignore single table failure
        }
      }
      if (active) setQrMap(next);
    };
    void buildAll();
    return () => {
      active = false;
    };
  }, [tables, origin]);

  useEffect(() => {
    if (!wifiSsid.trim()) {
      setWifiQrUrl('');
      return;
    }
    const payload = buildWifiQrPayload(wifiSsid, wifiPassword, wifiEncryption);
    QRCode.toDataURL(payload, { width: 260, margin: 1, color: { dark: '#121A16', light: '#FFFFFF' } })
      .then((url) => setWifiQrUrl(url))
      .catch(() => setWifiQrUrl(''));
  }, [wifiSsid, wifiPassword, wifiEncryption]);

  useEffect(() => {
    if (!isStaffAuthorized) return;
    const unsub = onSnapshot(
      query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setFeedbackList(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              orderNumber: data.orderNumber ? Number(data.orderNumber) : undefined,
              guestName: data.guestName ? String(data.guestName) : undefined,
              guestPhone: data.guestPhone ? String(data.guestPhone) : undefined,
              ratingOverall: Number(data.ratingOverall ?? 5),
              ratingFood: Number(data.ratingFood ?? 5),
              ratingService: Number(data.ratingService ?? 5),
              comment: data.comment ? String(data.comment) : undefined,
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      () => {
        try {
          const local = JSON.parse(localStorage.getItem('greenleaf_feedback_local') || '[]');
          if (Array.isArray(local)) {
            setFeedbackList(
              local.map((x: Record<string, unknown>) => ({
                id: String(x.id ?? Math.random()),
                orderNumber: x.orderNumber ? Number(x.orderNumber) : undefined,
                guestName: x.guestName ? String(x.guestName) : undefined,
                guestPhone: x.guestPhone ? String(x.guestPhone) : undefined,
                ratingOverall: Number(x.ratingOverall ?? 5),
                ratingFood: Number(x.ratingFood ?? 5),
                ratingService: Number(x.ratingService ?? 5),
                comment: x.comment ? String(x.comment) : undefined,
                createdAt: x.createdAt ? new Date(String(x.createdAt)) : new Date(),
              }))
            );
          }
        } catch {
          // ignore
        }
      }
    );
    return unsub;
  }, [isStaffAuthorized]);

  const filteredTables = useMemo(
    () =>
      tables
        .filter((t) => zoneFilter === 'All' || t.zone === zoneFilter)
        .sort((a, b) => a.number - b.number),
    [tables, zoneFilter]
  );

  const avgRating = useMemo(() => {
    if (feedbackList.length === 0) return null;
    const sum = feedbackList.reduce((s, f) => s + f.ratingOverall, 0);
    return (sum / feedbackList.length).toFixed(1);
  }, [feedbackList]);

  const toggleSelected = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSaveWifiToSettings = async () => {
    await saveSettings({
      ...settings,
      wifiSsid: wifiSsid.trim(),
      wifiPassword,
      wifiEncryption,
    });
  };

  const downloadSingleTent = async (tbl: DiningTable) => {
    try {
      const png = await renderTentCardPng({
        restaurantName: settings.restaurantName,
        address: settings.address,
        table: tbl,
        orderUrl: `${origin}/?mode=table&t=${tbl.number}`,
        orderQrDataUrl: qrMap[tbl.id] || '',
        wifiSsid: wifiSsid.trim(),
        wifiPassword,
        wifiEncryption,
        wifiQrDataUrl: wifiQrUrl,
        tagline,
      });
      const slug = `table-${String(tbl.number).padStart(2, '0')}-tent.png`;
      triggerDownload(png, slug);
      notify(`Downloaded ${slug}.`);
    } catch {
      notify('Could not export PNG card.', 'crimson');
    }
  };

  const downloadBatchTents = async () => {
    const targets = filteredTables.filter((t) => selectedIds.includes(t.id));
    if (targets.length === 0) {
      notify('Select at least one table to export.', 'amber');
      return;
    }
    setExporting(true);
    try {
      for (const tbl of targets) {
        await downloadSingleTent(tbl);
        await new Promise((r) => setTimeout(r, 180));
      }
      notify(`Exported ${targets.length} table tent PNG card${targets.length === 1 ? '' : 's'}.`);
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteFeedback = async (id: string) => {
    setFeedbackList((prev) => prev.filter((f) => f.id !== id));
    if (!isStaffAuthorized) return;
    try {
      await deleteDoc(doc(db, 'feedback', id));
      notify('Feedback entry removed.');
    } catch {
      // ignore if local-only
    }
  };

  const printableTable = tables.find((t) => t.id === selectedTableId) || tables[0];

  const statusTone: Record<TableStatus, string> = {
    available: 'text-[#047857] bg-[#ECFDF5] border-[#A7F3D0]',
    occupied: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]',
    billing: 'text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]',
    reserved: 'text-[#4B5B54] bg-[#EFF4F1] border-[#DCE3DF]',
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            Table QR Studio, Tent Cards &amp; Feedback
          </h2>
          <p className="text-sm text-[#4B5B54]">
            Export downloadable PNG tent cards with ordering URLs and auto-connect guest Wi-Fi QRs.
          </p>
        </div>
        <div className="flex items-center gap-1.5 bg-white border border-[#DCE3DF] rounded-lg p-1 self-start sm:self-auto">
          {(
            [
              ['tents', 'Bulk Tent Cards (PNG)'],
              ['tables', 'Tables & Status'],
              ['reservations', `Reservations & Feedback (${reservations.length + feedbackList.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer ${
                tab === id ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:text-[#121A16]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: BULK TABLE TENT CARDS (PNG EXPORT) */}
      {tab === 'tents' && (
        <div className="space-y-5">
          {/* Wi-Fi & Card Config Panel */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4 text-xs print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Wifi className="w-4 h-4 text-[#047857]" />
                <div>
                  <h3 className="font-display text-sm font-bold text-[#121A16]">
                    Card Branding &amp; Guest Wi-Fi Auto-Connect QR
                  </h3>
                  <p className="text-[11px] text-[#6D7D76]">
                    Every exported PNG card includes both the table&apos;s direct Order Menu QR and an auto-connect Wi-Fi QR with readable password.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleSaveWifiToSettings()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#047857] text-[#047857] font-semibold hover:bg-[#ECFDF5] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Wi-Fi to Cloud
              </button>
            </div>

            <div className="grid sm:grid-cols-12 gap-3">
              <div className="sm:col-span-3">
                <label className="block font-medium text-[#4B5B54] mb-1">Wi-Fi SSID</label>
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  placeholder="e.g. Greenleaf_Guest"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-medium text-[#4B5B54] mb-1">Wi-Fi Password</label>
                <input
                  type="text"
                  value={wifiPassword}
                  onChange={(e) => setWifiPassword(e.target.value)}
                  placeholder="e.g. bistro2083"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#4B5B54] mb-1">Encryption</label>
                <select
                  value={wifiEncryption}
                  onChange={(e) => setWifiEncryption(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  <option value="WPA">WPA/WPA2</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">Open</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block font-medium text-[#4B5B54] mb-1">Card Tagline</label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#DCE3DF]">
              <div className="flex flex-wrap items-center gap-1.5">
                {['All', ...TABLE_ZONES].map((z) => (
                  <button
                    key={z}
                    onClick={() => setZoneFilter(z)}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                      zoneFilter === z ? 'bg-[#047857] text-white' : 'bg-[#F6F8F7] text-[#4B5B54] hover:bg-[#EFF4F1]'
                    }`}
                  >
                    {z}
                  </button>
                ))}
                <button
                  onClick={() => setSelectedIds(filteredTables.map((t) => t.id))}
                  className="ml-2 text-[#047857] font-medium hover:underline cursor-pointer"
                >
                  Select All
                </button>
                <button
                  onClick={() => setSelectedIds([])}
                  className="ml-1 text-[#6D7D76] font-medium hover:underline cursor-pointer"
                >
                  Clear
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold text-[#121A16] hover:bg-[#EFF4F1] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Sheet
                </button>
                <button
                  disabled={exporting || selectedIds.length === 0}
                  onClick={() => void downloadBatchTents()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {exporting
                    ? 'Exporting...'
                    : `Download Selected PNGs (${filteredTables.filter((t) => selectedIds.includes(t.id)).length})`}
                </button>
              </div>
            </div>
          </div>

          {/* Live Tent Card Preview Grid */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5 print-area print-tent-grid">
            {filteredTables.map((tbl) => {
              const checked = selectedIds.includes(tbl.id);
              const fullUrl = `${origin}/?mode=table&t=${tbl.number}`;
              return (
                <div
                  key={tbl.id}
                  className={`print-tent-card bg-white rounded-2xl border-2 overflow-hidden flex flex-col transition-colors ${
                    checked ? 'border-[#047857]' : 'border-[#DCE3DF]'
                  }`}
                >
                  {/* Tent Header */}
                  <div className="bg-[#047857] text-white px-4 py-3 text-center relative">
                    <label className="absolute left-3 top-3 inline-flex items-center cursor-pointer print:hidden">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSelected(tbl.id)}
                        aria-label={`Select Table ${tbl.number}`}
                        className="w-4 h-4 rounded accent-white"
                      />
                    </label>
                    <p className="font-display font-bold text-base leading-tight">{settings.restaurantName}</p>
                    <p className="text-[10px] text-[#A7F3D0] truncate">{settings.address}</p>
                  </div>

                  <div className="p-4 flex-1 flex flex-col items-center text-center space-y-2.5">
                    <span className="px-3 py-0.5 rounded-full bg-[#ECFDF5] border border-[#047857] font-mono text-xs font-bold text-[#047857]">
                      TABLE {tbl.number} · {tbl.zone}
                    </span>
                    <p className="text-[11px] font-medium text-[#121A16]">{tagline}</p>

                    <div className="w-36 h-36 rounded-xl border border-[#DCE3DF] p-2 bg-white flex items-center justify-center">
                      {qrMap[tbl.id] ? (
                        <img src={qrMap[tbl.id]} alt={`Order QR Table ${tbl.number}`} className="w-full h-full object-contain" />
                      ) : (
                        <QrCode className="w-8 h-8 text-[#6D7D76]" />
                      )}
                    </div>
                    <p className="text-[10px] font-mono text-[#6D7D76] break-all leading-tight px-1">
                      {fullUrl}
                    </p>

                    {/* Auto-connect Wi-Fi Box */}
                    <div className="w-full mt-auto pt-2.5 border-t border-dashed border-[#C3CEC8]">
                      {wifiSsid.trim() && wifiQrUrl ? (
                        <div className="flex items-center gap-2.5 p-2 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] text-left">
                          <img src={wifiQrUrl} alt="Guest Wi-Fi QR" className="w-12 h-12 rounded bg-white p-0.5 border border-[#DCE3DF] shrink-0" />
                          <div className="min-w-0 flex-1 text-[10px]">
                            <p className="font-bold text-[#047857] uppercase">Free Guest Wi-Fi</p>
                            <p className="font-mono text-[#121A16] truncate">SSID: {wifiSsid}</p>
                            <p className="font-mono text-[#121A16] truncate">
                              Pass: {wifiEncryption === 'nopass' || !wifiPassword ? 'Open' : wifiPassword}
                            </p>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[10px] text-[#6D7D76] py-1">
                          Enter Wi-Fi SSID above to attach auto-connect QR.
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="px-4 py-2.5 bg-[#F6F8F7] border-t border-[#DCE3DF] flex items-center gap-2 print:hidden">
                    <button
                      onClick={() => void downloadSingleTent(tbl)}
                      className="flex-1 h-8 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PNG
                    </button>
                    <button
                      onClick={() => onOpenTablePreview(tbl.number)}
                      title="Open table ordering page"
                      className="h-8 px-2.5 inline-flex items-center justify-center rounded-lg border border-[#DCE3DF] bg-white text-[#4B5B54] hover:text-[#047857] cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: TABLES & STATUS */}
      {tab === 'tables' && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {tables.map((tbl) => {
            const qrSrc = qrMap[tbl.id];
            return (
              <div
                key={tbl.id}
                onClick={() => setSelectedTableId(tbl.id)}
                className={`bg-white border rounded-xl p-5 flex flex-col items-center text-center transition-colors cursor-pointer ${
                  printableTable?.id === tbl.id ? 'border-[#047857]' : 'border-[#DCE3DF] hover:border-[#047857]/50'
                }`}
              >
                <div className="w-full flex items-center justify-between text-xs text-[#6D7D76] mb-3">
                  <span>{tbl.zone}</span>
                  <span className="font-mono tabular-nums">{tbl.seats} seats</span>
                </div>

                <div className="w-36 h-36 rounded-lg border border-[#DCE3DF] bg-white p-2 mb-3 flex items-center justify-center">
                  {qrSrc ? (
                    <img src={qrSrc} alt={`QR code for ${tbl.label}`} className="w-full h-full object-contain" />
                  ) : (
                    <QrCode className="w-10 h-10 text-[#6D7D76]" />
                  )}
                </div>

                <h3 className="font-display text-lg font-bold text-[#121A16]">{tbl.label}</h3>
                <p className="text-[11px] font-mono text-[#6D7D76] truncate max-w-full mt-0.5 mb-3">
                  ?mode=table&amp;t={tbl.number}
                </p>

                <div className="w-full flex items-center justify-between gap-2 pt-3 border-t border-[#DCE3DF]">
                  <select
                    aria-label={`Status for ${tbl.label}`}
                    value={tbl.status}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => void updateTableStatus(tbl, e.target.value as TableStatus)}
                    className={`h-8 px-2 rounded border text-xs font-medium capitalize ${statusTone[tbl.status]}`}
                  >
                    <option value="available">Available</option>
                    <option value="occupied">Occupied</option>
                    <option value="billing">Billing</option>
                    <option value="reserved">Reserved</option>
                  </select>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenTablePreview(tbl.number);
                    }}
                    className="inline-flex items-center gap-1 h-8 px-2.5 rounded border border-[#DCE3DF] text-xs font-medium text-[#121A16] hover:bg-[#ECFDF5] hover:text-[#047857] hover:border-[#A7F3D0] cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: RESERVATIONS & GUEST FEEDBACK */}
      {tab === 'reservations' && (
        <div className="space-y-6">
          {/* Reservations Queue */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] flex items-center gap-2 font-display text-sm font-semibold text-[#121A16]">
              <Calendar className="w-4 h-4 text-[#047857]" />
              Incoming Table Reservations ({reservations.length})
            </div>
            {reservations.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#6D7D76]">
                Guest table booking requests from the Online Storefront will appear here.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE3DF]">
                {reservations.map((r) => (
                  <div key={r.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="text-sm font-semibold text-[#121A16]">
                        {r.guestName}{' '}
                        <span className="font-mono font-normal text-[#6D7D76]">
                          · {r.partySize} guests · {r.zone}
                        </span>
                      </p>
                      <p className="font-mono text-[#6D7D76] tabular-nums mt-0.5">
                        {r.date} at {r.time}
                        {r.guestPhone ? ` · ${r.guestPhone}` : ''}
                        {r.notes ? ` · ${r.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`font-semibold capitalize ${r.status === 'confirmed' || r.status === 'seated' ? 'text-[#047857]' : r.status === 'cancelled' ? 'text-[#B91C1C]' : 'text-[#B45309]'}`}>
                        {r.status}
                      </span>
                      {r.status === 'pending' && (
                        <button
                          onClick={() => void updateReservationStatus(r, 'confirmed')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#047857] text-white font-medium cursor-pointer"
                        >
                          <Check className="w-3 h-3" />Confirm
                        </button>
                      )}
                      {r.status === 'confirmed' && (
                        <button
                          onClick={() => void updateReservationStatus(r, 'seated')}
                          className="px-2.5 py-1 rounded border border-[#047857] text-[#047857] font-medium cursor-pointer"
                        >
                          Mark Seated
                        </button>
                      )}
                      <button
                        onClick={() => void deleteReservation(r.id)}
                        aria-label={`Delete reservation for ${r.guestName}`}
                        className="p-1 text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Customer Feedback QR Survey Responses */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-display text-sm font-semibold text-[#121A16]">
                <MessageSquareHeart className="w-4 h-4 text-[#047857]" />
                Guest Feedback Responses ({feedbackList.length})
              </div>
              {avgRating && (
                <span className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#B45309]">
                  <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  {avgRating} / 5.0 avg
                </span>
              )}
            </div>
            {feedbackList.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#6D7D76]">
                Responses from customers who scan the feedback QR on printed 80mm receipts will appear here.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE3DF]">
                {feedbackList.map((f) => (
                  <div key={f.id} className="px-5 py-3.5 flex flex-wrap items-start justify-between gap-3 text-xs">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-0.5 font-mono font-bold text-[#B45309]">
                          <Star className="w-3.5 h-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                          {f.ratingOverall}/5
                        </span>
                        <span className="text-[#6D7D76] font-mono">
                          Food {f.ratingFood}/5 · Service {f.ratingService}/5
                        </span>
                        {f.orderNumber ? (
                          <span className="font-mono text-[#047857] font-semibold">Order #{f.orderNumber}</span>
                        ) : null}
                      </div>
                      {f.comment && <p className="text-[#121A16]">{f.comment}</p>}
                      <p className="text-[11px] text-[#6D7D76]">
                        {f.guestName || 'Anonymous guest'}
                        {f.guestPhone ? ` · ${f.guestPhone}` : ''} · {f.createdAt.toLocaleString()}
                      </p>
                    </div>
                    <button
                      onClick={() => void handleDeleteFeedback(f.id)}
                      aria-label="Delete feedback"
                      className="p-1 text-[#6D7D76] hover:text-[#B91C1C] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
