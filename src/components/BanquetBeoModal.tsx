import { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { numberToWordsNpr } from '../utils/nepal';
import type { BanquetBooking } from '../types';

export interface BeoLineItem {
  label: string;
  qty: number;
  rate: number;
  amount: number;
}

export interface BeoTimelineItem {
  time: string;
  activity: string;
  owner: string;
}

export interface BeoExtras {
  seatingStyle?: string;
  packageLabel?: string;
  menuLines?: string[];
  addonItems?: BeoLineItem[];
  runSheet?: BeoTimelineItem[];
  discount?: number;
  docMode?: 'beo' | 'quote';
}

interface BanquetBeoModalProps {
  booking: BanquetBooking;
  extras?: BeoExtras;
  onClose: () => void;
}

const DEFAULT_RUN_SHEET: BeoTimelineItem[] = [
  { time: '09:30', activity: 'Hall setup, linen, stage & AV sound check', owner: 'Banquet Ops' },
  { time: '11:30', activity: 'Welcome drinks & starter counter ready', owner: 'Bar / Service' },
  { time: '13:00', activity: 'Main buffet / plated meal service opens', owner: 'Kitchen Pass' },
  { time: '16:30', activity: 'Tea/coffee service & final bill review', owner: 'Captain / Desk' },
];

export function BanquetBeoModal({ booking, extras, onClose }: BanquetBeoModalProps) {
  const { settings, formatMoney } = useRestaurant();
  const [mode, setMode] = useState<'beo' | 'quote'>(extras?.docMode || 'quote');

  const cateringSubtotal = booking.pax * booking.plateRate;
  const addonItems = extras?.addonItems || [];
  const addonTotal = addonItems.reduce((s, a) => s + a.amount, 0);
  const discount = Math.max(0, extras?.discount || 0);
  const grossContract =
    extras?.addonItems && extras.addonItems.length > 0
      ? cateringSubtotal + booking.hallHireFee + booking.avCharges + addonTotal - discount
      : booking.totalAmount;
  const taxRate = settings.taxRate || 0.13;
  const taxableBase = Number((Math.max(0, grossContract) / (1 + taxRate)).toFixed(2));
  const vatIncluded = Number((Math.max(0, grossContract) - taxableBase).toFixed(2));
  const balanceDue = Math.max(0, grossContract - booking.advancePaid);
  const runSheet = extras?.runSheet && extras.runSheet.length > 0 ? extras.runSheet : DEFAULT_RUN_SHEET;

  return (
    <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-xl border border-[#DCE3DF] overflow-hidden my-auto">
        <div className="px-5 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <h3 className="font-display font-bold text-sm text-[#121A16]">
              {mode === 'quote' ? 'Wedding / Event Quotation' : 'Banquet Event Order (BEO)'} — {booking.bookingNo}
            </h3>
            <div className="flex bg-white border border-[#DCE3DF] p-0.5 rounded-lg text-[11px]">
              <button
                onClick={() => setMode('quote')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  mode === 'quote' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
                }`}
              >
                Client Quote
              </button>
              <button
                onClick={() => setMode('beo')}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  mode === 'beo' ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'
                }`}
              >
                Ops BEO Sheet
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print A4 {mode === 'quote' ? 'Quote' : 'BEO'}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[#EFF4F1] text-[#4B5B54] cursor-pointer"
              aria-label="Close BEO"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable A4 Sheet */}
        <div className="p-8 space-y-5 text-[#121A16] print-area">
          <div className="flex items-start justify-between border-b-2 border-[#121A16] pb-4">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight">
                {settings.restaurantName}
              </h1>
              <p className="text-xs text-[#4B5B54]">{settings.address}</p>
              <p className="text-xs text-[#4B5B54] font-mono">
                {settings.phone ? `Tel: ${settings.phone}` : ''}
                {settings.taxId ? ` · PAN/VAT: ${settings.taxId}` : ''}
              </p>
            </div>
            <div className="text-right">
              <p className="font-display text-sm font-bold uppercase tracking-wider text-[#047857]">
                {mode === 'quote' ? 'Banquet & Wedding Quote' : 'Banquet Event Order (BEO)'}
              </p>
              <p className="font-mono text-xs text-[#4B5B54]">Ref: {booking.bookingNo}</p>
              <p className="font-mono text-[11px] font-bold mt-1 uppercase">
                Status: {booking.status}
                {extras?.seatingStyle ? ` · ${extras.seatingStyle}` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs border border-[#DCE3DF] rounded-lg p-3.5 bg-[#F6F8F7]">
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Event Title</p>
              <p className="font-bold">{booking.eventTitle}</p>
              {extras?.packageLabel && <p className="text-[10px] text-[#047857]">{extras.packageLabel}</p>}
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Hall / Venue</p>
              <p className="font-bold">{booking.hallName}</p>
              <p className="text-[10px] capitalize text-[#4B5B54]">{booking.slot.replace('_', ' ')} slot</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Date (AD / BS)</p>
              <p className="font-mono font-bold">{booking.eventDateAd}</p>
              <p className="font-mono text-[10px] text-[#4B5B54]">BS {booking.eventDateBs}</p>
            </div>
            <div>
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">Client Contact</p>
              <p className="font-bold">{booking.clientName}</p>
              <p className="font-mono text-[10px] text-[#4B5B54]">{booking.clientPhone || '—'}</p>
            </div>
          </div>

          {/* Itemized Quotation Table */}
          <div className="border border-[#DCE3DF] rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                <tr>
                  <th className="text-left px-4 py-2 font-semibold">Description</th>
                  <th className="text-right px-3 py-2 font-semibold">Qty / Pax</th>
                  <th className="text-right px-3 py-2 font-semibold">Rate</th>
                  <th className="text-right px-4 py-2 font-semibold">Amount (NPR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                <tr>
                  <td className="px-4 py-2 font-medium">
                    Per-Plate Catering Package {extras?.packageLabel ? `(${extras.packageLabel})` : ''}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{booking.pax} pax</td>
                  <td className="px-3 py-2 text-right font-mono">{formatMoney(booking.plateRate)}</td>
                  <td className="px-4 py-2 text-right font-mono font-semibold">{formatMoney(cateringSubtotal)}</td>
                </tr>
                {booking.hallHireFee > 0 && (
                  <tr>
                    <td className="px-4 py-2 font-medium">Hall Hire &amp; Venue Setup ({booking.hallName})</td>
                    <td className="px-3 py-2 text-right font-mono">1</td>
                    <td className="px-3 py-2 text-right font-mono">{formatMoney(booking.hallHireFee)}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">{formatMoney(booking.hallHireFee)}</td>
                  </tr>
                )}
                {booking.avCharges > 0 && (
                  <tr>
                    <td className="px-4 py-2 font-medium">AV, Sound System &amp; Lighting</td>
                    <td className="px-3 py-2 text-right font-mono">1</td>
                    <td className="px-3 py-2 text-right font-mono">{formatMoney(booking.avCharges)}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">{formatMoney(booking.avCharges)}</td>
                  </tr>
                )}
                {addonItems.map((ad, idx) => (
                  <tr key={`${ad.label}-${idx}`}>
                    <td className="px-4 py-2 font-medium">{ad.label}</td>
                    <td className="px-3 py-2 text-right font-mono">{ad.qty}</td>
                    <td className="px-3 py-2 text-right font-mono">{formatMoney(ad.rate)}</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">{formatMoney(ad.amount)}</td>
                  </tr>
                ))}
                {discount > 0 && (
                  <tr className="text-[#047857]">
                    <td className="px-4 py-2 font-medium" colSpan={3}>Special Package Discount</td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">-{formatMoney(discount)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* Menu Highlights */}
          {extras?.menuLines && extras.menuLines.length > 0 && (
            <div className="border border-[#DCE3DF] rounded-lg p-3.5 text-xs space-y-1.5">
              <p className="font-bold text-[#121A16] uppercase text-[10px] tracking-wider">
                Curated Menu Selections
              </p>
              <div className="grid sm:grid-cols-2 gap-1.5 text-[11px] text-[#4B5B54]">
                {extras.menuLines.map((line, i) => (
                  <p key={i} className="leading-snug">• {line}</p>
                ))}
              </div>
            </div>
          )}

          {/* Event Run-Sheet (always featured on BEO mode, compact on Quote mode) */}
          {mode === 'beo' && (
            <div className="border border-[#DCE3DF] rounded-lg overflow-hidden">
              <div className="px-4 py-1.5 bg-[#F6F8F7] border-b border-[#DCE3DF] text-[10px] font-bold uppercase tracking-wider text-[#121A16]">
                Event Run-Sheet Timeline &amp; Ops Assignments
              </div>
              <table className="w-full text-[11px]">
                <tbody className="divide-y divide-[#DCE3DF]">
                  {runSheet.map((row, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-1.5 font-mono font-bold w-24 text-[#047857]">{row.time}</td>
                      <td className="px-3 py-1.5 text-[#121A16]">{row.activity}</td>
                      <td className="px-4 py-1.5 text-right text-[#4B5B54] font-medium w-36">{row.owner}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Checklist + VAT Breakdown */}
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="border border-[#DCE3DF] rounded-lg p-3.5 space-y-1.5">
              <p className="font-bold text-[#121A16] uppercase text-[10px] tracking-wider">
                {mode === 'beo' ? 'Department Readiness Checklist' : 'Inclusions & Event Notes'}
              </p>
              {[
                'Kitchen: Final menu tasting & buffet warmers confirmed',
                'Hall Setup: Stage, seating chart & floral backdrop ready',
                'AV & Sound: Mics, projector & backup generator tested',
                'Service Team: Dedicated banquet captain & servers assigned',
              ].map((line) => (
                <label key={line} className="flex items-start gap-2 text-[11px] text-[#4B5B54]">
                  <span className="w-3.5 h-3.5 mt-0.5 rounded-sm border border-[#121A16] shrink-0 inline-block" />
                  <span>{line}</span>
                </label>
              ))}
              {booking.notes && (
                <p className="text-[11px] bg-[#F6F8F7] border border-[#DCE3DF] rounded p-2 mt-2">
                  <strong>Notes:</strong> {booking.notes}
                </p>
              )}
            </div>

            <div className="border border-[#DCE3DF] rounded-lg p-3.5 bg-[#F6F8F7] space-y-1.5">
              <div className="flex justify-between text-[#4B5B54]">
                <span>Taxable Amount (÷ 1.13)</span>
                <span className="font-mono tabular-nums">{formatMoney(taxableBase)}</span>
              </div>
              <div className="flex justify-between text-[#4B5B54]">
                <span>Included 13% VAT</span>
                <span className="font-mono tabular-nums">{formatMoney(vatIncluded)}</span>
              </div>
              <div className="flex justify-between text-[#4B5B54]">
                <span>Mandatory Service Charge</span>
                <span className="font-mono">रू 0</span>
              </div>
              <div className="flex justify-between font-bold text-[#121A16] pt-1.5 border-t border-[#DCE3DF]">
                <span>Total Contract Value</span>
                <span className="font-mono tabular-nums">{formatMoney(grossContract)}</span>
              </div>
              <div className="flex justify-between text-[#047857] font-semibold">
                <span>Advance Paid (बैना)</span>
                <span className="font-mono tabular-nums">-{formatMoney(booking.advancePaid)}</span>
              </div>
              <div className="flex justify-between font-bold text-[#B45309] text-sm pt-1 border-t border-[#DCE3DF]">
                <span>Balance Due</span>
                <span className="font-mono tabular-nums">{formatMoney(balanceDue)}</span>
              </div>
              <p className="text-[10px] italic text-[#4B5B54]">
                In Words: {numberToWordsNpr(Math.max(0, grossContract))}
              </p>
            </div>
          </div>

          <p className="text-[10px] text-[#4B5B54] leading-relaxed border-t border-[#DCE3DF] pt-3">
            <strong>Terms:</strong> Final guaranteed guest count (pax) must be confirmed 48 hours prior to the event. Baina advance secures the hall reservation date. Zero mandatory service charge (voluntary tips only) as per Supreme Court of Nepal directive.
          </p>

          <div className={`grid gap-8 pt-6 text-xs ${mode === 'beo' ? 'grid-cols-3' : 'grid-cols-2'}`}>
            <div className="border-t border-[#121A16] pt-2 text-center">
              <p className="font-semibold">Client / Signatory</p>
              <p className="text-[10px] text-[#6D7D76]">{booking.clientName}</p>
            </div>
            {mode === 'beo' && (
              <div className="border-t border-[#121A16] pt-2 text-center">
                <p className="font-semibold">Executive Chef</p>
                <p className="text-[10px] text-[#6D7D76]">Kitchen Acknowledgement</p>
              </div>
            )}
            <div className="border-t border-[#121A16] pt-2 text-center">
              <p className="font-semibold">Banquet Manager</p>
              <p className="text-[10px] text-[#6D7D76]">{settings.restaurantName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
