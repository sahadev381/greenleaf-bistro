import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Coins,
  FileSpreadsheet,
  FileText,
  Lock,
  Moon,
  Printer,
  Utensils,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import {
  NightAuditReportModal,
  type NightAuditChecklistItem,
  type NightAuditReportSnapshot,
} from './NightAuditReportModal';
import { adToBs } from '../utils/nepal';

export function HotelNightAuditView() {
  const { orders, settings, formatMoney, notify } = useRestaurant();
  const {
    rooms,
    reservations,
    activeCheckedInReservations,
    roomBookingRequests,
    kycRecords,
    folioItems,
    nightAudits,
    fxRates,
    businessDate,
    kpis,
    runNightAudit,
    saveFxRate,
  } = useHotel();

  const [auditNotes, setAuditNotes] = useState('');
  const [running, setRunning] = useState(false);
  const [verifiedIds, setVerifiedIds] = useState<string[]>([]);
  const [reportSnapshot, setReportSnapshot] = useState<NightAuditReportSnapshot | null>(null);

  const bsToday = useMemo(() => adToBs(new Date(`${businessDate}T00:00:00Z`)).iso, [businessDate]);
  const alreadyAuditedToday = nightAudits.some((a) => a.businessDateAd === businessDate);

  const openPosBills = useMemo(
    () =>
      orders.filter(
        (o) => o.paymentStatus === 'unpaid' && o.status !== 'cancelled' && o.paymentMethod !== 'room_folio'
      ),
    [orders]
  );

  const pendingWebReqs = useMemo(
    () => roomBookingRequests.filter((r) => r.status === 'pending'),
    [roomBookingRequests]
  );

  const missingKycRes = useMemo(
    () =>
      activeCheckedInReservations.filter(
        (res) => !kycRecords.some((k) => k.reservationId === res.id)
      ),
    [activeCheckedInReservations, kycRecords]
  );

  const pendingDepartures = useMemo(
    () =>
      reservations.filter(
        (r) => r.status === 'checked_in' && r.checkOutDate <= businessDate
      ),
    [reservations, businessDate]
  );

  const roomLines = useMemo(
    () =>
      activeCheckedInReservations.map((res) => {
        const posted = folioItems.some(
          (f) =>
            !f.voided &&
            f.reservationId === res.id &&
            f.category === 'room_rent' &&
            f.nightAuditDate === businessDate
        );
        return {
          roomNumber: res.roomNumber,
          guestName: res.guestName,
          mealPlan: res.mealPlan,
          nightlyRateNpr: res.nightlyRateNpr,
          posted,
        };
      }),
    [activeCheckedInReservations, folioItems, businessDate]
  );

  const revenueSummary = useMemo(() => {
    const projectedRoomRevenue = roomLines.reduce((s, r) => s + r.nightlyRateNpr, 0);
    const postedTodayRoomRev = folioItems
      .filter(
        (f) =>
          !f.voided &&
          f.category === 'room_rent' &&
          f.nightAuditDate === businessDate
      )
      .reduce((s, f) => s + Math.max(0, f.amountNpr), 0);
    const roomRevenue = Math.max(projectedRoomRevenue, postedTodayRoomRev);

    const fbRevenue = orders
      .filter(
        (o) =>
          o.status !== 'cancelled' &&
          o.createdAt.toISOString().slice(0, 10) === businessDate
      )
      .reduce((s, o) => s + o.total, 0);

    const ancillaryRevenue = folioItems
      .filter(
        (f) =>
          !f.voided &&
          f.amountNpr > 0 &&
          f.category !== 'room_rent' &&
          f.category !== 'pos_fb' &&
          f.category !== 'room_service' &&
          f.createdAt.toISOString().slice(0, 10) === businessDate
      )
      .reduce((s, f) => s + f.amountNpr, 0);

    const totalRevenue = Number((roomRevenue + fbRevenue + ancillaryRevenue).toFixed(2));
    const taxRate = settings.taxRate || 0.13;
    const taxableBase = Number((totalRevenue / (1 + taxRate)).toFixed(2));
    const vatIncluded = Number((totalRevenue - taxableBase).toFixed(2));
    const sellableRooms = Math.max(1, kpis.sellableRooms || rooms.length);
    const adr =
      activeCheckedInReservations.length > 0
        ? Number((roomRevenue / activeCheckedInReservations.length).toFixed(2))
        : kpis.adr;
    const revpar = Number((roomRevenue / sellableRooms).toFixed(2));
    const occupancyPct = Math.min(
      100,
      Math.round((activeCheckedInReservations.length / sellableRooms) * 100)
    );

    return {
      roomRevenue,
      fbRevenue,
      ancillaryRevenue,
      totalRevenue,
      taxableBase,
      vatIncluded,
      adr,
      revpar,
      occupancyPct,
    };
  }, [roomLines, folioItems, orders, businessDate, settings.taxRate, kpis, rooms.length, activeCheckedInReservations.length]);

  const checklist: NightAuditChecklistItem[] = useMemo(
    () => [
      {
        id: 'pos',
        step: '1',
        title: 'Unclosed Restaurant POS Bills',
        detail:
          openPosBills.length === 0
            ? 'All restaurant checks settled or posted to room.'
            : `${openPosBills.length} open check(s) pending settlement.`,
        status: openPosBills.length === 0 ? 'pass' : 'warn',
        verified: verifiedIds.includes('pos'),
      },
      {
        id: 'departures',
        step: '2',
        title: 'Due Departures & Check-Outs',
        detail:
          pendingDepartures.length === 0
            ? 'No overdue check-outs remaining for today.'
            : `${pendingDepartures.length} guest(s) due out on or before ${businessDate}.`,
        status: pendingDepartures.length === 0 ? 'pass' : 'warn',
        verified: verifiedIds.includes('departures'),
      },
      {
        id: 'arrivals',
        step: '3',
        title: 'Pending Arrivals & Website Booking Requests',
        detail: `${kpis.arrivalsToday} arrival(s) today · ${pendingWebReqs.length} unreviewed web booking request(s).`,
        status: pendingWebReqs.length === 0 ? 'pass' : 'warn',
        verified: verifiedIds.includes('arrivals'),
      },
      {
        id: 'kyc',
        step: '4',
        title: 'Guest KYC / Police Register Verification',
        detail:
          missingKycRes.length === 0
            ? 'Every in-house guest has a recorded KYC entry.'
            : `${missingKycRes.length} in-house guest(s) missing Citizenship/Passport KYC.`,
        status: missingKycRes.length === 0 ? 'pass' : 'warn',
        verified: verifiedIds.includes('kyc'),
      },
      {
        id: 'hk',
        step: '5',
        title: 'Housekeeping Sync & OOO Blocks',
        detail: `${kpis.dirtyCount} dirty · ${kpis.cleanCount} clean/ready · ${kpis.oooCount} out-of-order.`,
        status: kpis.dirtyCount === 0 ? 'pass' : 'warn',
        verified: verifiedIds.includes('hk'),
      },
      {
        id: 'tariffs',
        step: '6',
        title: 'Auto-Post Nightly Room Tariffs & Meal Plans',
        detail: `${roomLines.filter((r) => !r.posted).length} room(s) queued · Total ${formatMoney(revenueSummary.roomRevenue)} VAT-incl.`,
        status: 'pass',
        verified: verifiedIds.includes('tariffs'),
      },
      {
        id: 'fx',
        step: '7',
        title: 'Multi-Currency FX Rates Checked',
        detail: fxRates.map((f) => `${f.code} ${f.rateToNpr}`).join(' · '),
        status: 'pass',
        verified: verifiedIds.includes('fx'),
      },
      {
        id: 'lock',
        step: '8',
        title: 'Lock Business Date & Advance Calendar',
        detail: alreadyAuditedToday
          ? `${businessDate} is already locked.`
          : `Ready to lock ${businessDate} (BS ${bsToday}) and roll forward.`,
        status: alreadyAuditedToday ? 'warn' : 'pass',
        verified: verifiedIds.includes('lock'),
      },
    ],
    [
      openPosBills.length,
      pendingDepartures.length,
      pendingWebReqs.length,
      missingKycRes.length,
      kpis,
      roomLines,
      revenueSummary.roomRevenue,
      fxRates,
      alreadyAuditedToday,
      businessDate,
      bsToday,
      verifiedIds,
      formatMoney,
    ]
  );

  const completedChecks = checklist.filter((c) => c.status === 'pass' || c.verified).length;
  const checkPct = Math.round((completedChecks / checklist.length) * 100);

  const currentSnapshot: NightAuditReportSnapshot = {
    businessDateAd: businessDate,
    businessDateBs: bsToday,
    isLocked: alreadyAuditedToday,
    occupancyPct: revenueSummary.occupancyPct,
    occupiedCount: activeCheckedInReservations.length,
    sellableRooms: kpis.sellableRooms || rooms.length,
    dirtyCount: kpis.dirtyCount,
    oooCount: kpis.oooCount,
    adr: revenueSummary.adr,
    revpar: revenueSummary.revpar,
    roomRevenue: revenueSummary.roomRevenue,
    fbRevenue: revenueSummary.fbRevenue,
    ancillaryRevenue: revenueSummary.ancillaryRevenue,
    totalRevenue: revenueSummary.totalRevenue,
    breakfastPax: kpis.mealForecast.breakfastPax,
    lunchPax: kpis.mealForecast.lunchPax,
    dinnerPax: kpis.mealForecast.dinnerPax,
    auditNotes: auditNotes.trim() || undefined,
    checklist,
    roomLines,
  };

  const toggleVerify = (id: string) => {
    setVerifiedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    const summaryRows = [
      { Metric: 'Property Name', Value: settings.restaurantName },
      { Metric: 'Business Date (AD)', Value: businessDate },
      { Metric: 'Business Date (BS)', Value: bsToday },
      { Metric: 'Status', Value: alreadyAuditedToday ? 'Locked' : 'Pre-Close Draft' },
      { Metric: 'Sellable Rooms', Value: kpis.sellableRooms || rooms.length },
      { Metric: 'Occupied Rooms', Value: activeCheckedInReservations.length },
      { Metric: 'Occupancy %', Value: `${revenueSummary.occupancyPct}%` },
      { Metric: 'ADR (NPR)', Value: revenueSummary.adr },
      { Metric: 'RevPAR (NPR)', Value: revenueSummary.revpar },
      { Metric: 'Room Revenue (NPR)', Value: revenueSummary.roomRevenue },
      { Metric: 'F&B Revenue (NPR)', Value: revenueSummary.fbRevenue },
      { Metric: 'Ancillary Revenue (NPR)', Value: revenueSummary.ancillaryRevenue },
      { Metric: 'Total EOD Revenue (NPR)', Value: revenueSummary.totalRevenue },
      { Metric: 'Taxable Base ÷ 1.13 (NPR)', Value: revenueSummary.taxableBase },
      { Metric: 'Included 13% VAT (NPR)', Value: revenueSummary.vatIncluded },
      { Metric: 'Mandatory Service Charge', Value: 0 },
      { Metric: 'Auditor Notes', Value: auditNotes.trim() },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'EOD Summary');

    const checkRows = checklist.map((c) => ({
      Step: c.step,
      Check: c.title,
      Detail: c.detail,
      Status: c.status.toUpperCase(),
      AuditorVerified: c.verified ? 'YES' : 'NO',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(checkRows), 'Audit Checklist');

    const roomRows = roomLines.map((rl) => ({
      RoomNo: rl.roomNumber,
      Guest: rl.guestName,
      MealPlan: rl.mealPlan,
      NightlyRateNpr: rl.nightlyRateNpr,
      PostingStatus: rl.posted ? 'POSTED' : 'QUEUED',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(roomRows), 'Room Revenue');

    const mealRows = [
      { Meal: 'Breakfast (CP/MAP/AP)', ExpectedPax: kpis.mealForecast.breakfastPax },
      { Meal: 'Lunch (AP)', ExpectedPax: kpis.mealForecast.lunchPax },
      { Meal: 'Dinner (MAP/AP)', ExpectedPax: kpis.mealForecast.dinnerPax },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(mealRows), 'Meal Forecast');

    const fxRows = fxRates.map((fx) => ({
      Currency: fx.code,
      Name: fx.name,
      RateToNpr: fx.rateToNpr,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(fxRows), 'FX Rates');

    const histRows = nightAudits.map((a) => ({
      DateAD: a.businessDateAd,
      DateBS: a.businessDateBs,
      ClosedBy: a.closedBy,
      OccupancyPct: a.occupancyPct,
      ADR: a.adr,
      RevPAR: a.revpar,
      RoomRevenue: a.roomRevenue,
      FBRevenue: a.fbRevenue,
      TotalRevenue: a.totalRevenue,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(histRows), 'Audit History');

    XLSX.writeFile(wb, `night_audit_eod_${businessDate}.xlsx`);
    notify(`Exported 6-sheet Night Audit Excel report for ${businessDate}.`);
  };

  const handleCloseDay = async () => {
    setRunning(true);
    try {
      await runNightAudit(auditNotes);
      setAuditNotes('');
      setVerifiedIds([]);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            Automated Night Audit &amp; End-of-Day Close
          </h2>
          <p className="text-sm text-[#4B5B54]">
            Business Date: <strong className="font-mono">{businessDate}</strong> (BS {bsToday}) · Automated checks, occupancy &amp; yield KPIs, and PDF/Excel EOD exports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            onClick={handleExportExcel}
            className="h-9 px-3.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#047857] hover:text-[#047857] cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#047857]" />
            Export Excel (.xlsx)
          </button>
          <button
            onClick={() => setReportSnapshot(currentSnapshot)}
            className="h-9 px-3.5 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#065F46] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            PDF / Print EOD Report
          </button>
        </div>
      </div>

      {/* Live Occupancy & Room Revenue KPI Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          {
            label: 'Occupancy %',
            val: `${revenueSummary.occupancyPct}%`,
            sub: `${activeCheckedInReservations.length}/${kpis.sellableRooms || rooms.length} sellable`,
            accent: 'text-[#047857]',
          },
          {
            label: 'ADR',
            val: formatMoney(revenueSummary.adr),
            sub: 'Avg daily rate',
            accent: 'text-[#121A16]',
          },
          {
            label: 'RevPAR',
            val: formatMoney(revenueSummary.revpar),
            sub: 'Rev / avail room',
            accent: 'text-[#047857]',
          },
          {
            label: 'Room Revenue',
            val: formatMoney(revenueSummary.roomRevenue),
            sub: `${roomLines.length} occupied`,
            accent: 'text-[#1D4ED8]',
          },
          {
            label: 'F&B Revenue',
            val: formatMoney(revenueSummary.fbRevenue),
            sub: 'POS + room service',
            accent: 'text-[#121A16]',
          },
          {
            label: 'Gross EOD Total',
            val: formatMoney(revenueSummary.totalRevenue),
            sub: `VAT incl. ${formatMoney(revenueSummary.vatIncluded)}`,
            accent: 'text-[#047857]',
          },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#DCE3DF] rounded-xl p-3.5">
            <p className="text-[11px] text-[#6D7D76]">{k.label}</p>
            <p className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${k.accent}`}>{k.val}</p>
            <p className="text-[10px] text-[#6D7D76] truncate">{k.sub}</p>
          </div>
        ))}
      </div>

      {/* Tomorrow's Kitchen Meal Plan Forecast */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl p-5">
        <div className="flex items-center gap-2 mb-3">
          <Utensils className="w-4 h-4 text-[#047857]" />
          <h3 className="font-display text-sm font-bold text-[#121A16]">
            Kitchen Meal Plan Headcount Forecast (In-House Guests)
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0]">
            <p className="text-[11px] text-[#047857] font-medium">Breakfast (CP/MAP/AP)</p>
            <p className="font-mono text-2xl font-bold text-[#047857]">{kpis.mealForecast.breakfastPax}</p>
            <p className="text-[10px] text-[#065F46]">pax expected</p>
          </div>
          <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A]">
            <p className="text-[11px] text-[#B45309] font-medium">Lunch (AP)</p>
            <p className="font-mono text-2xl font-bold text-[#B45309]">{kpis.mealForecast.lunchPax}</p>
            <p className="text-[10px] text-[#92400E]">pax expected</p>
          </div>
          <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE]">
            <p className="text-[11px] text-[#1D4ED8] font-medium">Dinner (MAP/AP)</p>
            <p className="font-mono text-2xl font-bold text-[#1D4ED8]">{kpis.mealForecast.dinnerPax}</p>
            <p className="text-[10px] text-[#1E40AF]">pax expected</p>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        {/* 8-Step Automated Close-of-Day Checklist */}
        <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-[#047857]" />
                <h3 className="font-display text-sm font-bold text-[#121A16]">
                  8-Point Automated Close-of-Day Checklist
                </h3>
              </div>
              <span className="font-mono text-xs font-bold text-[#047857]">
                {completedChecks}/{checklist.length} ready ({checkPct}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#EFF4F1] overflow-hidden">
              <div
                className="h-full bg-[#047857] transition-all duration-300"
                style={{ width: `${checkPct}%` }}
              />
            </div>
          </div>

          <div className="space-y-2 text-xs">
            {checklist.map((item) => {
              const isOk = item.status === 'pass';
              return (
                <div
                  key={item.id}
                  className={`p-3 rounded-lg border flex items-start gap-3 ${
                    isOk
                      ? 'bg-[#F6F8F7] border-[#DCE3DF]'
                      : item.verified
                        ? 'bg-[#ECFDF5]/60 border-[#A7F3D0]'
                        : 'bg-[#FFFBEB]/60 border-[#FDE68A]'
                  }`}
                >
                  <span
                    className={`w-6 h-6 rounded-full flex items-center justify-center font-mono text-[11px] font-bold shrink-0 ${
                      isOk || item.verified
                        ? 'bg-[#047857] text-white'
                        : 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]'
                    }`}
                  >
                    {item.step}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-[#121A16]">{item.title}</p>
                      {!isOk && !item.verified && (
                        <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                      )}
                    </div>
                    <p className="text-[#4B5B54]">{item.detail}</p>
                  </div>
                  {isOk ? (
                    <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0 mt-0.5" />
                  ) : (
                    <button
                      onClick={() => toggleVerify(item.id)}
                      className={`px-2 py-1 rounded border text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                        item.verified
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                          : 'bg-white border-[#DCE3DF] text-[#4B5B54] hover:border-[#047857]'
                      }`}
                    >
                      <Check className="w-3 h-3" />
                      {item.verified ? 'Reviewed' : 'Acknowledge'}
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <input
            value={auditNotes}
            onChange={(e) => setAuditNotes(e.target.value)}
            placeholder="Night auditor handover notes (optional — included on PDF & Excel reports)..."
            className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs"
          />

          <button
            disabled={running || alreadyAuditedToday}
            onClick={() => void handleCloseDay()}
            className="w-full h-11 rounded-lg bg-[#047857] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#065F46] disabled:opacity-45 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {alreadyAuditedToday
              ? 'Business Date Already Locked'
              : running
                ? 'Running Night Audit...'
                : `Run Night Audit & Roll Date (${businessDate})`}
          </button>
        </div>

        {/* Right Column: Room Tariff Preview + FX Rates */}
        <div className="lg:col-span-5 space-y-5">
          {/* Room-by-Room Revenue Summary */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#121A16]">
                Tonight&apos;s Room Tariff Summary ({roomLines.length})
              </h3>
              <span className="font-mono text-xs font-bold text-[#047857]">
                {formatMoney(revenueSummary.roomRevenue)}
              </span>
            </div>
            <div className="max-h-56 overflow-y-auto divide-y divide-[#DCE3DF] text-xs">
              {roomLines.length === 0 ? (
                <p className="p-6 text-center text-[#6D7D76]">No occupied rooms checked in right now.</p>
              ) : (
                roomLines.map((rl, idx) => (
                  <div key={`${rl.roomNumber}-${idx}`} className="px-4 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#121A16] truncate">
                        <span className="font-mono text-[#047857] mr-1.5">#{rl.roomNumber}</span>
                        {rl.guestName}
                      </p>
                      <p className="text-[10px] font-mono text-[#6D7D76]">
                        {rl.mealPlan} · {rl.posted ? 'Posted to folio' : 'Queued for auto-post'}
                      </p>
                    </div>
                    <span className="font-mono font-semibold text-[#121A16] shrink-0">
                      {formatMoney(rl.nightlyRateNpr)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Multi-Currency FX Rates */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Coins className="w-4 h-4 text-[#047857]" />
              <h3 className="font-display text-sm font-bold text-[#121A16]">
                Foreign Exchange Rates (Base: NPR)
              </h3>
            </div>
            <p className="text-xs text-[#6D7D76]">
              Used for tourist quotes and settlement receipts. Official IRD tax invoices always store NPR base totals.
            </p>
            <div className="space-y-2">
              {fxRates.map((fx) => (
                <div
                  key={fx.code}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs"
                >
                  <div>
                    <p className="font-mono font-bold text-[#121A16]">{fx.code}</p>
                    <p className="text-[11px] text-[#6D7D76]">{fx.name}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[#6D7D76] font-mono">1 = रू</span>
                    <input
                      type="number"
                      step="0.1"
                      defaultValue={fx.rateToNpr}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v > 0 && v !== fx.rateToNpr) {
                          void saveFxRate({ ...fx, rateToNpr: v });
                        }
                      }}
                      className="w-20 h-8 px-2 rounded border border-[#DCE3DF] bg-white font-mono text-right font-semibold"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Historical Night Audits Table */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-[#121A16]">
            Locked Night Audit History ({nightAudits.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
              <tr>
                <th className="text-left px-4 py-2.5 font-medium">Business Date</th>
                <th className="text-right px-3 py-2.5 font-medium">Occ %</th>
                <th className="text-right px-3 py-2.5 font-medium">ADR</th>
                <th className="text-right px-3 py-2.5 font-medium">RevPAR</th>
                <th className="text-right px-3 py-2.5 font-medium">Room Rev</th>
                <th className="text-right px-3 py-2.5 font-medium">F&amp;B Rev</th>
                <th className="text-right px-3 py-2.5 font-medium">Total Rev</th>
                <th className="text-right px-4 py-2.5 font-medium">Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {nightAudits.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-[#6D7D76]">
                    No locked Night Audits yet. Run your first end-of-day audit above.
                  </td>
                </tr>
              ) : (
                nightAudits.map((a) => (
                  <tr key={a.id} className="hover:bg-[#F6F8F7]">
                    <td className="px-4 py-2.5 font-mono">
                      <div className="font-bold text-[#121A16]">{a.businessDateAd}</div>
                      <div className="text-[10px] text-[#6D7D76]">
                        BS {a.businessDateBs} · by {a.closedBy}
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">{a.occupancyPct}%</td>
                    <td className="px-3 py-2.5 text-right font-mono">{formatMoney(a.adr)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{formatMoney(a.revpar)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{formatMoney(a.roomRevenue)}</td>
                    <td className="px-3 py-2.5 text-right font-mono">{formatMoney(a.fbRevenue)}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-[#047857]">
                      {formatMoney(a.totalRevenue)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        onClick={() =>
                          setReportSnapshot({
                            businessDateAd: a.businessDateAd,
                            businessDateBs: a.businessDateBs,
                            isLocked: true,
                            closedBy: a.closedBy,
                            occupancyPct: a.occupancyPct,
                            occupiedCount: Math.round(
                              ((a.occupancyPct || 0) / 100) * Math.max(1, kpis.sellableRooms || rooms.length)
                            ),
                            sellableRooms: kpis.sellableRooms || rooms.length,
                            dirtyCount: 0,
                            oooCount: 0,
                            adr: a.adr,
                            revpar: a.revpar,
                            roomRevenue: a.roomRevenue,
                            fbRevenue: a.fbRevenue,
                            ancillaryRevenue: Math.max(0, a.totalRevenue - a.roomRevenue - a.fbRevenue),
                            totalRevenue: a.totalRevenue,
                            breakfastPax: 0,
                            lunchPax: 0,
                            dinnerPax: 0,
                            checklist: [
                              {
                                id: 'locked',
                                step: '✓',
                                title: 'End-of-Day Audit Locked & Verified',
                                detail: `Closed by ${a.closedBy} on BS ${a.businessDateBs}`,
                                status: 'pass',
                                verified: true,
                              },
                            ],
                            roomLines: [],
                          })
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#DCE3DF] bg-white text-[11px] font-semibold hover:border-[#047857] hover:text-[#047857] cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        PDF
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {reportSnapshot && (
        <NightAuditReportModal
          snapshot={reportSnapshot}
          onClose={() => setReportSnapshot(null)}
        />
      )}
    </div>
  );
}
