import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Eraser, PenLine, Printer, ShieldCheck, X } from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { MEAL_PLAN_INFO } from '../utils/hotel';
import { adToBs } from '../utils/nepal';
import type { GuestKycRecord, HotelReservation } from '../types';

interface GuestGrcModalProps {
  reservation: HotelReservation;
  kycOverride?: Partial<GuestKycRecord>;
  onClose: () => void;
}

interface StoredSignatureRecord {
  dataUrl: string;
  signedAtIso: string;
  signedAtBs: string;
  idVerified: boolean;
}

function loadSignature(resId: string): StoredSignatureRecord | null {
  try {
    const raw = localStorage.getItem(`grc_sig_${resId}`);
    return raw ? (JSON.parse(raw) as StoredSignatureRecord) : null;
  } catch {
    return null;
  }
}

function persistSignature(resId: string, record: StoredSignatureRecord | null) {
  try {
    if (record) {
      localStorage.setItem(`grc_sig_${resId}`, JSON.stringify(record));
    } else {
      localStorage.removeItem(`grc_sig_${resId}`);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function GuestGrcModal({ reservation, kycOverride, onClose }: GuestGrcModalProps) {
  const { settings, formatMoney, notify } = useRestaurant();
  const { roomTypes, kycRecords } = useHotel();

  const roomType = roomTypes.find((rt) => rt.id === reservation.roomTypeId);
  const storedKyc = kycRecords.find((k) => k.reservationId === reservation.id);
  const kyc = kycOverride ? { ...storedKyc, ...kycOverride } : storedKyc;
  const checkInBs = reservation.checkInBs || adToBs(reservation.checkInDate).iso;
  const checkOutBs = adToBs(reservation.checkOutDate).iso;

  const [savedSig, setSavedSig] = useState<StoredSignatureRecord | null>(() => loadSignature(reservation.id));
  const [signingOpen, setSigningOpen] = useState(false);
  const [idVerified, setIdVerified] = useState(() => loadSignature(reservation.id)?.idVerified ?? false);
  const [hasStroke, setHasStroke] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  useEffect(() => {
    const rec = loadSignature(reservation.id);
    setSavedSig(rec);
    setIdVerified(rec?.idVerified ?? false);
  }, [reservation.id]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    ctx.strokeStyle = '#121A16';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
  };

  const saveCanvasSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas || !hasStroke) return;
    const now = new Date();
    const record: StoredSignatureRecord = {
      dataUrl: canvas.toDataURL('image/png'),
      signedAtIso: now.toISOString(),
      signedAtBs: adToBs(now).iso,
      idVerified,
    };
    persistSignature(reservation.id, record);
    setSavedSig(record);
    setSigningOpen(false);
    notify('Digital guest signature saved / पाहुनाको हस्ताक्षर सुरक्षित भयो');
  };

  const removeSignature = () => {
    persistSignature(reservation.id, null);
    setSavedSig(null);
    setHasStroke(false);
  };

  const toggleVerified = (next: boolean) => {
    setIdVerified(next);
    if (savedSig) {
      const updated = { ...savedSig, idVerified: next };
      persistSignature(reservation.id, updated);
      setSavedSig(updated);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-xl border border-[#DCE3DF] overflow-hidden my-auto">
        <div className="px-5 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <h3 className="font-display font-bold text-sm text-[#121A16]">
            Guest Registration Card / पाहुना दर्ता कार्ड (GRC) — Room #{reservation.roomNumber}
          </h3>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSigningOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#D1FAE5] cursor-pointer"
            >
              <PenLine className="w-3.5 h-3.5" />
              {savedSig ? 'Re-sign / पुनः हस्ताक्षर' : 'Digital Sign / हस्ताक्षर'}
            </button>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4 GRC
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[#EFF4F1] text-[#4B5B54] cursor-pointer"
              aria-label="Close GRC"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Touch/Mouse Signature Pad (Screen Only) */}
        {signingOpen && (
          <div className="px-6 py-4 bg-[#ECFDF5]/60 border-b border-[#A7F3D0] space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-display text-sm font-bold text-[#121A16]">
                  Capture Guest Signature · पाहुनाको हस्ताक्षर
                </p>
                <p className="text-[11px] text-[#4B5B54]">
                  Sign below using finger, stylus, or mouse. It will embed directly on the printable A4 GRC.
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#121A16] cursor-pointer">
                <input
                  type="checkbox"
                  checked={idVerified}
                  onChange={(e) => toggleVerified(e.target.checked)}
                  className="accent-[#047857]"
                />
                ID Verified / परिचयपत्र प्रमाणित
              </label>
            </div>
            <canvas
              ref={canvasRef}
              width={640}
              height={160}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-36 bg-white border-2 border-dashed border-[#047857]/50 rounded-lg touch-none cursor-crosshair"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={clearCanvas}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
              >
                <Eraser className="w-3.5 h-3.5" />
                Clear / मेटाउनुहोस्
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSigningOpen(false)}
                  className="px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#4B5B54] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!hasStroke}
                  onClick={saveCanvasSignature}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Save Signature / सुरक्षित गर्नुहोस्
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Printable A4 Sheet */}
        <div className="p-8 space-y-6 text-[#121A16] print-area">
          <div className="flex items-start justify-between border-b-2 border-[#121A16] pb-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {settings.restaurantName}
              </h1>
              <p className="text-xs text-[#4B5B54]">{settings.address}</p>
              <p className="text-xs text-[#4B5B54] font-mono">
                {settings.phone ? `Tel: ${settings.phone}` : ''}
                {settings.email ? ` · ${settings.email}` : ''}
                {settings.taxId ? ` · PAN/VAT: ${settings.taxId}` : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-sm font-bold uppercase tracking-wider text-[#047857]">
                Guest Registration Card
              </p>
              <p className="text-[11px] font-medium text-[#4B5B54]">पाहुना दर्ता कार्ड</p>
              <p className="font-mono text-xs text-[#4B5B54] mt-0.5">Ref: {reservation.reservationNo}</p>
              <p className="font-mono text-xs font-bold">
                Room #{reservation.roomNumber} · {roomType?.name || 'Standard'}
              </p>
            </div>
          </div>

          {/* Stay Details */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-[#DCE3DF] rounded-lg p-3.5 bg-[#F6F8F7]">
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Arrival / आगमन</p>
              <p className="font-mono font-bold">{reservation.checkInDate}</p>
              <p className="font-mono text-[10px] text-[#4B5B54]">BS {checkInBs}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Departure / प्रस्थान</p>
              <p className="font-mono font-bold">{reservation.checkOutDate}</p>
              <p className="font-mono text-[10px] text-[#4B5B54]">BS {checkOutBs}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Guests / पाहुना</p>
              <p className="font-mono font-bold">
                {reservation.adults}A{reservation.children > 0 ? ` + ${reservation.children}C` : ''} · {reservation.nights}N
              </p>
              <p className="text-[10px] text-[#047857] font-semibold">
                {MEAL_PLAN_INFO[reservation.mealPlan].short}
              </p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Tariff / दर</p>
              <p className="font-mono font-bold">{formatMoney(reservation.nightlyRateNpr)}</p>
              <p className="text-[10px] text-[#4B5B54]">13% VAT Inclusive</p>
            </div>
          </div>

          {/* Guest Identity & KYC Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#047857]">
                Guest Information &amp; KYC · पाहुनाको विवरण (Nepal Police / Tourism Register)
              </h2>
              {idVerified && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[10px] font-semibold text-[#047857]">
                  <ShieldCheck className="w-3 h-3" />
                  ID Verified / प्रमाणित
                </span>
              )}
            </div>
            <table className="w-full text-xs border border-[#DCE3DF]">
              <tbody>
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold w-1/4">Full Name / पूरा नाम</td>
                  <td className="px-3 py-2 w-1/4">{reservation.guestName}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold w-1/4">Phone / फोन</td>
                  <td className="px-3 py-2 font-mono w-1/4">{reservation.guestPhone || '____________'}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Nationality / राष्ट्रियता</td>
                  <td className="px-3 py-2">{reservation.nationality} ({reservation.isForeign ? 'Foreign' : 'Domestic'})</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">ID Type / परिचयपत्र</td>
                  <td className="px-3 py-2">{kyc?.idType || 'Citizenship / Passport'}</td>
                </tr>
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">ID / Passport No.</td>
                  <td className="px-3 py-2 font-mono">{kyc?.idNumber || '________________'}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Purpose / उद्देश्य</td>
                  <td className="px-3 py-2">{kyc?.purpose || 'Tourism / Business'}</td>
                </tr>
                {(reservation.isForeign || kyc?.visaNumber) && (
                  <tr className="border-b border-[#DCE3DF]">
                    <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Visa No. / Expiry</td>
                    <td className="px-3 py-2 font-mono">
                      {kyc?.visaNumber || '________'} / {kyc?.visaExpiry || '________'}
                    </td>
                    <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Port of Entry</td>
                    <td className="px-3 py-2">{kyc?.entryPort || 'TIA Kathmandu'}</td>
                  </tr>
                )}
                <tr className="border-b border-[#DCE3DF]">
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Arriving From / आएको ठाउँ</td>
                  <td className="px-3 py-2">{kyc?.comingFrom || '________________'}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Proceeding To / जाने ठाउँ</td>
                  <td className="px-3 py-2">{kyc?.goingTo || '________________'}</td>
                </tr>
                <tr>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Company / Group</td>
                  <td className="px-3 py-2">{reservation.groupName || 'Individual Guest'}</td>
                  <td className="px-3 py-2 bg-[#F6F8F7] font-semibold">Vehicle No. / सवारी नं.</td>
                  <td className="px-3 py-2 font-mono">{kyc?.vehicleNo || '________________'}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Terms & House Rules */}
          <div className="space-y-1.5 text-[11px] text-[#4B5B54] leading-relaxed border-t border-[#DCE3DF] pt-4">
            <p className="font-bold text-[#121A16] uppercase tracking-wider text-[10px]">
              Terms, Check-Out Policy &amp; House Rules · नियम तथा शर्तहरू
            </p>
            <ul className="list-disc pl-4 space-y-0.5">
              <li>
                Standard check-in is <strong>{settings.checkInTime || '14:00'}</strong> and check-out is{' '}
                <strong>{settings.checkOutTime || '12:00'}</strong>. Late check-out is subject to availability.
              </li>
              <li>
                All displayed tariffs include <strong>13% VAT</strong>. Zero mandatory service charge; gratuities are strictly voluntary.
              </li>
              <li>
                Management is not responsible for cash, jewellery, or valuables left unattended outside the room safe or front-desk deposit.
              </li>
              <li>
                Valid Government Photo ID / Passport &amp; Visa is mandatory for all adult guests per Nepal Police &amp; Tourism regulations.
              </li>
              <li>
                Guests agree to settle any room extras, minibar, laundry, transport, or restaurant bills before departure.
              </li>
            </ul>
          </div>

          {/* Signature Boxes */}
          <div className="grid grid-cols-2 gap-10 pt-4">
            <div className="text-center">
              <div className="h-20 flex flex-col items-center justify-end pb-1">
                {savedSig ? (
                  <img
                    src={savedSig.dataUrl}
                    alt="Guest digital signature"
                    className="max-h-16 object-contain mx-auto"
                  />
                ) : (
                  <span className="text-[10px] text-[#94A39B] italic print:hidden">
                    Click &ldquo;Digital Sign&rdquo; above or sign after printing
                  </span>
                )}
              </div>
              <div className="border-t border-[#121A16] pt-2 text-xs font-semibold">
                Guest Signature / पाहुनाको हस्ताक्षर
              </div>
              <p className="text-[10px] text-[#6D7D76] mt-0.5">
                {savedSig
                  ? `Signed digitally on BS ${savedSig.signedAtBs} (${savedSig.signedAtIso.slice(0, 10)})`
                  : 'I have read and agree to the house rules & tariff.'}
              </p>
              {savedSig && (
                <button
                  type="button"
                  onClick={removeSignature}
                  className="mt-1 text-[10px] text-[#B91C1C] hover:underline cursor-pointer print:hidden"
                >
                  Clear saved signature
                </button>
              )}
            </div>
            <div className="text-center">
              <div className="h-20 flex items-end justify-center pb-1">
                {idVerified && (
                  <span className="text-[10px] font-mono text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded">
                    ✓ KYC CHECKED · BS {adToBs(new Date()).iso}
                  </span>
                )}
              </div>
              <div className="border-t border-[#121A16] pt-2 text-xs font-semibold">
                Front Desk Signature / रिसेप्सन हस्ताक्षर
              </div>
              <p className="text-[10px] text-[#6D7D76] mt-0.5">ID verified &amp; key card issued.</p>
            </div>
          </div>

          {settings.wifiSsid && (
            <div className="text-center text-[10px] font-mono text-[#4B5B54] border-t border-dashed border-[#DCE3DF] pt-3">
              Guest Wi-Fi: <strong>{settings.wifiSsid}</strong>
              {settings.wifiPassword ? ` · Password: ${settings.wifiPassword}` : ' (Open)'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
