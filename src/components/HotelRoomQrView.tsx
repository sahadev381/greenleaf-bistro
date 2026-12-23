import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, Wifi } from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { buildWifiQrPayload } from '../utils/nepal';
import type { HotelRoom } from '../types';

async function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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

export function HotelRoomQrView() {
  const { settings, notify } = useRestaurant();
  const { rooms, roomTypes } = useHotel();

  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [wifiQr, setWifiQr] = useState('');
  const [exporting, setExporting] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const wifiSsid = settings.wifiSsid || '';
  const wifiPassword = settings.wifiPassword || '';
  const wifiEnc = settings.wifiEncryption || 'WPA';

  useEffect(() => {
    let active = true;
    const run = async () => {
      const next: Record<string, string> = {};
      for (const rm of rooms) {
        const url = `${origin}/?mode=room&r=${encodeURIComponent(rm.roomNumber)}`;
        next[rm.id] = await QRCode.toDataURL(url, { width: 320, margin: 1 });
      }
      if (active) setQrMap(next);
    };
    void run();
    return () => {
      active = false;
    };
  }, [rooms, origin]);

  useEffect(() => {
    if (!wifiSsid.trim()) {
      setWifiQr('');
      return;
    }
    QRCode.toDataURL(buildWifiQrPayload(wifiSsid, wifiPassword, wifiEnc), { width: 220, margin: 1 })
      .then((u) => setWifiQr(u))
      .catch(() => setWifiQr(''));
  }, [wifiSsid, wifiPassword, wifiEnc]);

  const downloadRoomPng = async (rm: HotelRoom) => {
    const orderQr = qrMap[rm.id];
    if (!orderQr) return;
    const canvas = document.createElement('canvas');
    canvas.width = 1000;
    canvas.height = 1420;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, 1000, 1420);
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 8;
    roundRect(ctx, 28, 28, 944, 1364, 34);
    ctx.stroke();

    ctx.fillStyle = '#047857';
    roundRect(ctx, 28, 28, 944, 220, 30);
    ctx.fill();
    ctx.fillRect(28, 190, 944, 58);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.font = 'bold 52px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(settings.restaurantName.slice(0, 26), 500, 122);
    ctx.fillStyle = '#A7F3D0';
    ctx.font = '500 22px "DM Sans", system-ui, sans-serif';
    ctx.fillText('In-Room Guest Concierge · Room Service · Wi-Fi', 500, 174);

    ctx.fillStyle = '#ECFDF5';
    roundRect(ctx, 300, 214, 400, 74, 37);
    ctx.fill();
    ctx.strokeStyle = '#047857';
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 40px "JetBrains Mono", monospace';
    ctx.fillText(`ROOM ${rm.roomNumber}`, 500, 265);

    const rtName = roomTypes.find((rt) => rt.id === rm.roomTypeId)?.name || 'Guest Room';
    ctx.fillStyle = '#4B5B54';
    ctx.font = '500 24px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`${rtName}  ·  Floor ${rm.floor}`, 500, 336);

    const qImg = await loadImg(orderQr);
    ctx.drawImage(qImg, 290, 385, 420, 420);

    ctx.fillStyle = '#047857';
    ctx.font = 'bold 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText('SCAN FOR ROOM SERVICE & HOUSEKEEPING', 500, 868);
    ctx.fillStyle = '#6D7D76';
    ctx.font = '500 18px "JetBrains Mono", monospace';
    ctx.fillText(`${origin}/?mode=room&r=${rm.roomNumber}`.slice(0, 58), 500, 908);

    ctx.fillStyle = '#F6F8F7';
    ctx.strokeStyle = '#DCE3DF';
    ctx.lineWidth = 3;
    roundRect(ctx, 76, 976, 848, 290, 24);
    ctx.fill();
    ctx.stroke();

    if (wifiSsid.trim() && wifiQr) {
      const wImg = await loadImg(wifiQr);
      ctx.fillStyle = '#FFFFFF';
      roundRect(ctx, 110, 1012, 218, 218, 16);
      ctx.fill();
      ctx.drawImage(wImg, 122, 1024, 194, 194);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#047857';
      ctx.font = 'bold 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('COMPLIMENTARY WI-FI', 360, 1070);
      ctx.fillStyle = '#121A16';
      ctx.font = 'bold 24px "JetBrains Mono", monospace';
      ctx.fillText(`Network: ${wifiSsid}`, 360, 1134);
      ctx.fillText(`Pass:    ${wifiEnc === 'nopass' || !wifiPassword ? 'Open' : wifiPassword}`, 360, 1184);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#4B5B54';
      ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Add Guest Wi-Fi in Settings to show Auto-Connect QR', 500, 1130);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#6D7D76';
    ctx.font = '500 20px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`Check-out: ${settings.checkOutTime || '12:00'}  ·  स्वागत छ · Enjoy your stay!`, 500, 1344);

    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `room-${rm.roomNumber}-welcome-card.png`;
    a.click();
  };

  const downloadAll = async () => {
    setExporting(true);
    try {
      for (const rm of rooms) {
        await downloadRoomPng(rm);
        await new Promise((r) => setTimeout(r, 150));
      }
      notify(`Exported ${rooms.length} Room Welcome PNG tent cards!`);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">In-Room Welcome &amp; Service QR Cards</h2>
          <p className="text-sm text-[#4B5B54]">
            Download PNG tent cards for every hotel room with Room Service Ordering QR, Housekeeping requests, and auto-connect Wi-Fi.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => window.print()}
            className="h-9 px-3.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Sheet
          </button>
          <button
            onClick={() => void downloadAll()}
            disabled={exporting}
            className="h-9 px-4 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {exporting ? 'Exporting...' : `Download All (${rooms.length} PNGs)`}
          </button>
        </div>
      </div>

      {!wifiSsid && (
        <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#B45309] flex items-center gap-2">
          <Wifi className="w-4 h-4 shrink-0" />
          Configure Guest Wi-Fi SSID &amp; Password in <strong>Settings → Organization &amp; Wi-Fi</strong> to embed auto-connect QR codes on every room card.
        </div>
      )}

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 print-tent-grid">
        {rooms.map((rm) => (
          <div key={rm.id} className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden flex flex-col print-tent-card">
            <div className="bg-[#047857] text-white px-4 py-3 text-center">
              <p className="font-display font-bold text-sm truncate">{settings.restaurantName}</p>
              <p className="font-mono text-xs text-[#A7F3D0] mt-0.5">ROOM #{rm.roomNumber}</p>
            </div>
            <div className="p-4 flex-1 flex flex-col items-center text-center gap-2">
              {qrMap[rm.id] && (
                <img src={qrMap[rm.id]} alt={`Room ${rm.roomNumber} QR`} className="w-36 h-36 border border-[#DCE3DF] rounded-lg p-1.5" />
              )}
              <p className="text-[11px] font-bold text-[#047857]">Room Service &amp; Housekeeping</p>
              {wifiSsid && (
                <p className="text-[10px] font-mono text-[#4B5B54]">
                  Wi-Fi: {wifiSsid} · Pass: {wifiPassword || 'Open'}
                </p>
              )}
            </div>
            <div className="px-4 py-2.5 bg-[#F6F8F7] border-t border-[#DCE3DF] print:hidden">
              <button
                onClick={() => void downloadRoomPng(rm)}
                className="w-full h-8 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download PNG
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
