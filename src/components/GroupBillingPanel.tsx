import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  MessageCircle,
  Printer,
  Users,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { buildWhatsAppGroupStatementUrl } from '../utils/whatsapp';
import { adToBs, numberToWordsNpr } from '../utils/nepal';
import type { HotelReservation, PaymentMethod } from '../types';

interface GroupSummary {
  key: string;
  label: string;
  agencyPhone?: string;
  reservations: HotelReservation[];
  agencyCharges: number;
  agencyCredits: number;
  agencyBalance: number;
  guestExtrasBalance: number;
  taxableBase: number;
  vatIncluded: number;
}

export function GroupBillingPanel() {
  const { settings, customers, formatMoney, notify } = useRestaurant();
  const { reservations, folioItems, postFolioItem } = useHotel();

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [settleMethod, setSettleMethod] = useState<PaymentMethod>('bank');
  const [settling, setSettling] = useState(false);

  const groups = useMemo<GroupSummary[]>(() => {
    const map = new Map<string, HotelReservation[]>();
    for (const res of reservations) {
      if (res.status === 'cancelled' || res.status === 'no_show') continue;
      const gLabel = (res.groupName || '').trim();
      const agencyCus = res.agencyCustomerId
        ? customers.find((c) => c.id === res.agencyCustomerId)
        : undefined;
      if (!gLabel && !agencyCus) continue;
      const key = gLabel || agencyCus?.name || res.agencyCustomerId!;
      const arr = map.get(key) || [];
      arr.push(res);
      map.set(key, arr);
    }

    const list: GroupSummary[] = [];
    for (const [key, resList] of map.entries()) {
      const ids = new Set(resList.map((r) => r.id));
      const relevantFolios = folioItems.filter((f) => ids.has(f.reservationId) && !f.voided);
      const agencyItems = relevantFolios.filter((f) => f.folioBucket === 'master_agency');
      const agencyCharges = agencyItems.filter((f) => f.amountNpr > 0).reduce((s, f) => s + f.amountNpr, 0);
      const agencyCredits = agencyItems.filter((f) => f.amountNpr < 0).reduce((s, f) => s + Math.abs(f.amountNpr), 0);
      const agencyBalance = Number((agencyCharges - agencyCredits).toFixed(2));
      const guestExtrasBalance = Number(
        relevantFolios
          .filter((f) => f.folioBucket === 'guest_extras')
          .reduce((s, f) => s + f.amountNpr, 0)
          .toFixed(2)
      );
      const taxRate = settings.taxRate || 0.13;
      const taxableBase = Number((agencyCharges / (1 + taxRate)).toFixed(2));
      const vatIncluded = Number((agencyCharges - taxableBase).toFixed(2));

      const linkedAgency = resList.find((r) => r.agencyCustomerId)?.agencyCustomerId;
      const cusObj = linkedAgency ? customers.find((c) => c.id === linkedAgency) : undefined;
      list.push({
        key,
        label: key,
        agencyPhone: cusObj?.phone || resList[0]?.guestPhone,
        reservations: resList,
        agencyCharges,
        agencyCredits,
        agencyBalance,
        guestExtrasBalance,
        taxableBase,
        vatIncluded,
      });
    }
    return list.sort((a, b) => b.agencyBalance - a.agencyBalance);
  }, [reservations, folioItems, customers, settings.taxRate]);

  const activeGroup = groups.find((g) => g.key === selectedKey) || groups[0] || null;

  const handleBulkSettle = async (group: GroupSummary) => {
    if (group.agencyBalance <= 0) return;
    setSettling(true);
    try {
      for (const res of group.reservations) {
        const resAgencyBal = folioItems
          .filter((f) => f.reservationId === res.id && !f.voided && f.folioBucket === 'master_agency')
          .reduce((s, f) => s + f.amountNpr, 0);
        if (resAgencyBal > 0.01) {
          await postFolioItem({
            reservationId: res.id,
            roomNumber: res.roomNumber,
            folioBucket: 'master_agency',
            category: 'payment',
            description: `Master Agency Settlement — ${group.label} (${settleMethod.toUpperCase()})`,
            qty: 1,
            unitPrice: Number(resAgencyBal.toFixed(2)),
            isCredit: true,
            paymentMethod: settleMethod,
          });
        }
      }
      notify(`Settled Master Agency folio for "${group.label}" (${formatMoney(group.agencyBalance)}).`);
    } finally {
      setSettling(false);
    }
  };

  if (groups.length === 0) {
    return (
      <div className="bg-white border border-[#DCE3DF] rounded-xl p-10 text-center space-y-2">
        <Building2 className="w-8 h-8 mx-auto text-[#6D7D76]" />
        <h3 className="font-display font-bold text-[#121A16]">No Active Group or Travel Agency Folios</h3>
        <p className="text-xs text-[#6D7D76] max-w-md mx-auto">
          When creating a booking, enter a <strong>Group / Agency Name</strong> (e.g., &ldquo;Himalayan Treks Group&rdquo; or &ldquo;Sharma Wedding Block&rdquo;) to consolidate room charges into one master statement here.
        </p>
      </div>
    );
  }

  return (
    <div className="grid lg:grid-cols-12 gap-5 items-start">
      {/* Group Selector Column */}
      <div className="lg:col-span-4 space-y-2.5">
        {groups.map((grp) => {
          const isSelected = activeGroup?.key === grp.key;
          return (
            <button
              key={grp.key}
              onClick={() => setSelectedKey(grp.key)}
              className={`w-full text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#ECFDF5] border-[#047857]'
                  : 'bg-white border-[#DCE3DF] hover:border-[#047857]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-[#121A16] truncate">{grp.label}</p>
                  <p className="text-[11px] text-[#4B5B54] inline-flex items-center gap-1 mt-0.5">
                    <Users className="w-3 h-3" /> {grp.reservations.length} room{grp.reservations.length > 1 ? 's' : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className={`font-mono text-sm font-bold tabular-nums ${grp.agencyBalance > 0 ? 'text-[#B45309]' : 'text-[#047857]'}`}>
                    {formatMoney(grp.agencyBalance)}
                  </p>
                  <p className="text-[10px] text-[#6D7D76]">{grp.agencyBalance > 0 ? 'Due' : 'Settled'}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Master Statement Sheet */}
      {activeGroup && (
        <div className="lg:col-span-8 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden print-area">
          <div className="px-6 py-4 border-b border-[#DCE3DF] bg-[#F6F8F7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-lg font-bold text-[#121A16]">{activeGroup.label}</h3>
              <p className="text-xs font-mono text-[#6D7D76]">
                Consolidated Master Statement · BS {adToBs(new Date()).iso} · {activeGroup.reservations.length} Rooms
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 print:hidden">
              <a
                href={buildWhatsAppGroupStatementUrl({
                  groupName: activeGroup.label,
                  roomCount: activeGroup.reservations.length,
                  agencyBalance: activeGroup.agencyBalance,
                  guestExtras: activeGroup.guestExtrasBalance,
                  phone: activeGroup.agencyPhone,
                  settings,
                  formatMoney,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#047857] hover:text-white"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp Statement
              </a>
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold hover:bg-[#EFF4F1] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print A4 Statement
              </button>
            </div>
          </div>

          <div className="p-6 space-y-5">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium">Room</th>
                    <th className="text-left px-3 py-2 font-medium">Guest</th>
                    <th className="text-left px-3 py-2 font-medium">Stay Dates</th>
                    <th className="text-left px-3 py-2 font-medium">Plan</th>
                    <th className="text-right px-3 py-2 font-medium">Agency Bal.</th>
                    <th className="text-right px-3 py-2 font-medium">Guest Extras</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {activeGroup.reservations.map((res) => {
                    const rf = folioItems.filter((f) => f.reservationId === res.id && !f.voided);
                    const aBal = rf
                      .filter((f) => f.folioBucket === 'master_agency')
                      .reduce((s, f) => s + f.amountNpr, 0);
                    const gBal = rf
                      .filter((f) => f.folioBucket === 'guest_extras')
                      .reduce((s, f) => s + f.amountNpr, 0);
                    return (
                      <tr key={res.id}>
                        <td className="px-3 py-2.5 font-mono font-bold">#{res.roomNumber}</td>
                        <td className="px-3 py-2.5 font-medium text-[#121A16]">{res.guestName}</td>
                        <td className="px-3 py-2.5 font-mono text-[11px] text-[#6D7D76]">
                          {res.checkInDate} → {res.checkOutDate} ({res.nights}N)
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[#047857] font-bold">{res.mealPlan}</td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                          {formatMoney(aBal)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-[#6D7D76] tabular-nums">
                          {formatMoney(gBal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="bg-[#F6F8F7] border border-[#DCE3DF] rounded-xl p-4 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#4B5B54]">
                <span>Master Agency Gross Charges</span>
                <span className="font-mono tabular-nums">{formatMoney(activeGroup.agencyCharges)}</span>
              </div>
              <div className="flex justify-between text-[#6D7D76]">
                <span>Taxable Value (÷ {(1 + (settings.taxRate || 0.13)).toFixed(2)})</span>
                <span className="font-mono tabular-nums">{formatMoney(activeGroup.taxableBase)}</span>
              </div>
              <div className="flex justify-between text-[#6D7D76]">
                <span>13% VAT Included</span>
                <span className="font-mono tabular-nums">{formatMoney(activeGroup.vatIncluded)}</span>
              </div>
              <div className="flex justify-between text-[#047857]">
                <span>Payments / Advances Received</span>
                <span className="font-mono tabular-nums">-{formatMoney(activeGroup.agencyCredits)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold text-[#121A16] pt-2 border-t border-[#DCE3DF]">
                <span>Net Master Agency Balance Due</span>
                <span className="font-mono tabular-nums">{formatMoney(activeGroup.agencyBalance)}</span>
              </div>
              <p className="text-[10px] italic text-[#4B5B54]">
                In Words: {numberToWordsNpr(Math.max(0, activeGroup.agencyBalance))} · Zero mandatory service charge.
              </p>
            </div>

            {activeGroup.agencyBalance > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DCE3DF] print:hidden">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[#4B5B54] font-medium">Settle Via:</span>
                  <select
                    value={settleMethod}
                    onChange={(e) => setSettleMethod(e.target.value as PaymentMethod)}
                    className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white font-medium"
                  >
                    <option value="bank">Bank Transfer / RTGS</option>
                    <option value="fonepay">Fonepay QR</option>
                    <option value="cash">Cash</option>
                    <option value="card">Card</option>
                  </select>
                </div>
                <button
                  disabled={settling}
                  onClick={() => void handleBulkSettle(activeGroup)}
                  className="h-9 px-4 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
                >
                  {settling ? 'Settling...' : `Settle All ${activeGroup.reservations.length} Rooms (${formatMoney(activeGroup.agencyBalance)})`}
                </button>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                <CheckCircle2 className="w-4 h-4" />
                Master Agency Balance Fully Settled
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
