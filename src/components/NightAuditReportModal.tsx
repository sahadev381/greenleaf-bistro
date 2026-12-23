import { Printer, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { numberToWordsNpr } from '../utils/nepal';

export interface NightAuditChecklistItem {
  id: string;
  step: string;
  title: string;
  detail: string;
  status: 'pass' | 'warn';
  verified: boolean;
}

export interface NightAuditRoomLine {
  roomNumber: string;
  guestName: string;
  mealPlan: string;
  nightlyRateNpr: number;
  posted: boolean;
}

export interface NightAuditReportSnapshot {
  businessDateAd: string;
  businessDateBs: string;
  isLocked: boolean;
  closedBy?: string;
  occupancyPct: number;
  occupiedCount: number;
  sellableRooms: number;
  dirtyCount: number;
  oooCount: number;
  adr: number;
  revpar: number;
  roomRevenue: number;
  fbRevenue: number;
  ancillaryRevenue: number;
  totalRevenue: number;
  breakfastPax: number;
  lunchPax: number;
  dinnerPax: number;
  auditNotes?: string;
  checklist: NightAuditChecklistItem[];
  roomLines: NightAuditRoomLine[];
}

interface NightAuditReportModalProps {
  snapshot: NightAuditReportSnapshot;
  onClose: () => void;
}

export function NightAuditReportModal({ snapshot, onClose }: NightAuditReportModalProps) {
  const { settings, formatMoney } = useRestaurant();

  const taxRate = settings.taxRate || 0.13;
  const taxableBase = Number((snapshot.totalRevenue / (1 + taxRate)).toFixed(2));
  const vatIncluded = Number((snapshot.totalRevenue - taxableBase).toFixed(2));

  return (
    <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-3xl bg-white rounded-xl border border-[#DCE3DF] overflow-hidden my-auto">
        <div className="px-5 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between print:hidden">
          <div>
            <h3 className="font-display font-bold text-sm text-[#121A16]">
              End-of-Day Night Audit Report — {snapshot.businessDateAd}
            </h3>
            <p className="text-[11px] text-[#6D7D76]">
              Use browser Print → Save as PDF for an archival A4 copy.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Save PDF
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-[#EFF4F1] text-[#4B5B54] cursor-pointer"
              aria-label="Close report"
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
                Night Audit EOD Report
              </p>
              <p className="font-mono text-xs font-bold">
                AD {snapshot.businessDateAd} · BS {snapshot.businessDateBs}
              </p>
              <p className="text-[11px] font-mono text-[#4B5B54] mt-0.5">
                {snapshot.isLocked ? `LOCKED (${snapshot.closedBy || 'Auditor'})` : 'PRE-CLOSE DRAFT'}
              </p>
            </div>
          </div>

          {/* Core Occupancy & Yield KPIs */}
          <div className="grid grid-cols-4 gap-3 text-center text-xs">
            <div className="border border-[#DCE3DF] rounded-lg p-3 bg-[#ECFDF5]">
              <p className="text-[10px] uppercase text-[#047857] font-semibold">Occupancy</p>
              <p className="font-mono text-xl font-bold text-[#047857]">{snapshot.occupancyPct}%</p>
              <p className="text-[10px] text-[#065F46]">
                {snapshot.occupiedCount}/{snapshot.sellableRooms} sellable
              </p>
            </div>
            <div className="border border-[#DCE3DF] rounded-lg p-3 bg-[#F6F8F7]">
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">ADR</p>
              <p className="font-mono text-lg font-bold text-[#121A16]">{formatMoney(snapshot.adr)}</p>
              <p className="text-[10px] text-[#6D7D76]">Avg Daily Rate</p>
            </div>
            <div className="border border-[#DCE3DF] rounded-lg p-3 bg-[#F6F8F7]">
              <p className="text-[10px] uppercase text-[#6D7D76] font-semibold">RevPAR</p>
              <p className="font-mono text-lg font-bold text-[#121A16]">{formatMoney(snapshot.revpar)}</p>
              <p className="text-[10px] text-[#6D7D76]">Per Avail Room</p>
            </div>
            <div className="border border-[#DCE3DF] rounded-lg p-3 bg-[#EFF6FF]">
              <p className="text-[10px] uppercase text-[#1D4ED8] font-semibold">Tomorrow Pax</p>
              <p className="font-mono text-sm font-bold text-[#1D4ED8]">
                B:{snapshot.breakfastPax} L:{snapshot.lunchPax} D:{snapshot.dinnerPax}
              </p>
              <p className="text-[10px] text-[#1E40AF]">
                Dirty:{snapshot.dirtyCount} · OOO:{snapshot.oooCount}
              </p>
            </div>
          </div>

          {/* Revenue Summary */}
          <div className="border border-[#DCE3DF] rounded-lg overflow-hidden">
            <div className="px-4 py-2 bg-[#F6F8F7] border-b border-[#DCE3DF] text-[11px] font-bold uppercase tracking-wider">
              Daily Revenue &amp; VAT Summary (NPR)
            </div>
            <div className="p-4 grid sm:grid-cols-2 gap-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[#4B5B54]">Room Tariff &amp; Meal Plans</span>
                  <span className="font-mono font-semibold">{formatMoney(snapshot.roomRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5B54]">Restaurant &amp; Room Service F&amp;B</span>
                  <span className="font-mono font-semibold">{formatMoney(snapshot.fbRevenue)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#4B5B54]">Minibar, Laundry &amp; Ancillary</span>
                  <span className="font-mono font-semibold">{formatMoney(snapshot.ancillaryRevenue)}</span>
                </div>
                <div className="flex justify-between font-bold text-[#121A16] pt-1.5 border-t border-[#DCE3DF]">
                  <span>Gross End-of-Day Revenue</span>
                  <span className="font-mono text-[#047857]">{formatMoney(snapshot.totalRevenue)}</span>
                </div>
              </div>
              <div className="space-y-1.5 bg-[#F6F8F7] border border-[#DCE3DF] rounded-lg p-3">
                <div className="flex justify-between text-[#4B5B54]">
                  <span>Taxable Base (÷ {(1 + taxRate).toFixed(2)})</span>
                  <span className="font-mono">{formatMoney(taxableBase)}</span>
                </div>
                <div className="flex justify-between text-[#4B5B54]">
                  <span>Included 13% VAT</span>
                  <span className="font-mono">{formatMoney(vatIncluded)}</span>
                </div>
                <div className="flex justify-between text-[#4B5B54]">
                  <span>Mandatory Service Charge</span>
                  <span className="font-mono">रू 0</span>
                </div>
                <p className="text-[10px] italic text-[#4B5B54] pt-1 border-t border-[#DCE3DF]">
                  In Words: {numberToWordsNpr(Math.max(0, snapshot.totalRevenue))}
                </p>
              </div>
            </div>
          </div>

          {/* Room-by-Room Revenue Lines */}
          {snapshot.roomLines.length > 0 && (
            <div className="border border-[#DCE3DF] rounded-lg overflow-hidden">
              <div className="px-4 py-1.5 bg-[#F6F8F7] border-b border-[#DCE3DF] text-[10px] font-bold uppercase tracking-wider">
                Room-by-Room Night Tariff Ledger ({snapshot.roomLines.length})
              </div>
              <table className="w-full text-[11px]">
                <thead className="border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-3 py-1.5 font-semibold">Room</th>
                    <th className="text-left px-3 py-1.5 font-semibold">Guest</th>
                    <th className="text-left px-2 py-1.5 font-semibold">Plan</th>
                    <th className="text-left px-2 py-1.5 font-semibold">Status</th>
                    <th className="text-right px-3 py-1.5 font-semibold">Tariff (NPR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {snapshot.roomLines.map((rl, i) => (
                    <tr key={`${rl.roomNumber}-${i}`}>
                      <td className="px-3 py-1.5 font-mono font-bold">#{rl.roomNumber}</td>
                      <td className="px-3 py-1.5">{rl.guestName}</td>
                      <td className="px-2 py-1.5 font-mono">{rl.mealPlan}</td>
                      <td className="px-2 py-1.5 font-mono text-[10px]">
                        {rl.posted ? 'POSTED' : 'QUEUED'}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono font-semibold">
                        {formatMoney(rl.nightlyRateNpr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Close-of-Day Checklist */}
          <div className="border border-[#DCE3DF] rounded-lg overflow-hidden">
            <div className="px-4 py-1.5 bg-[#F6F8F7] border-b border-[#DCE3DF] text-[10px] font-bold uppercase tracking-wider">
              Automated Close-of-Day Audit Checklist
            </div>
            <table className="w-full text-[11px]">
              <tbody className="divide-y divide-[#DCE3DF]">
                {snapshot.checklist.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-1.5 font-mono font-bold w-8">{item.step}</td>
                    <td className="px-2 py-1.5 font-semibold">{item.title}</td>
                    <td className="px-2 py-1.5 text-[#4B5B54]">{item.detail}</td>
                    <td className="px-3 py-1.5 text-right font-mono font-bold w-24">
                      {item.status === 'pass' ? 'PASS' : item.verified ? 'REVIEWED' : 'WARN'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {snapshot.auditNotes && (
            <div className="border border-[#DCE3DF] rounded-lg p-3 bg-[#F6F8F7] text-xs">
              <strong>Auditor Handover Notes:</strong> {snapshot.auditNotes}
            </div>
          )}

          <div className="grid grid-cols-3 gap-8 pt-6 text-xs">
            <div className="border-t border-[#121A16] pt-2 text-center">
              <p className="font-semibold">Night Auditor</p>
              <p className="text-[10px] text-[#6D7D76]">{snapshot.closedBy || 'Signature & Time'}</p>
            </div>
            <div className="border-t border-[#121A16] pt-2 text-center">
              <p className="font-semibold">Front Office Manager</p>
              <p className="text-[10px] text-[#6D7D76]">Reviewed &amp; Verified</p>
            </div>
            <div className="border-t border-[#121A16] pt-2 text-center">
              <p className="font-semibold">General Manager / Owner</p>
              <p className="text-[10px] text-[#6D7D76]">{settings.restaurantName}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
