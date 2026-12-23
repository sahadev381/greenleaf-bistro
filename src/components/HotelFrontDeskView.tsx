import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  BedDouble,
  Building2,
  CalendarDays,
  CheckCircle2,
  Compass,
  FileText,
  KeyRound,
  MessageCircle,
  Plus,
  Printer,
  Settings2,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { RoomFolioDrawer } from './RoomFolioDrawer';
import { GuestGrcModal } from './GuestGrcModal';
import { GroupBillingPanel } from './GroupBillingPanel';
import { ConciergeDeskPanel } from './ConciergeDeskPanel';
import {
  addDaysIso,
  BOOKING_SOURCE_INFO,
  calcNights,
  computeNightlyTariffNpr,
  MEAL_PLAN_INFO,
  ROOM_STATUS_STYLE,
} from '../utils/hotel';
import { adToBs } from '../utils/nepal';
import {
  buildWhatsAppBookingConfirmUrl,
  buildWhatsAppCheckInWelcomeUrl,
} from '../utils/whatsapp';
import type {
  BookingSource,
  GuestKycRecord,
  HotelReservation,
  HotelRoom,
  IdDocType,
  MealPlan,
  RoomType,
} from '../types';

type FrontDeskTab = 'rack' | 'tape' | 'groups' | 'concierge' | 'setup';

export function HotelFrontDeskView() {
  const { settings, formatMoney, customers } = useRestaurant();
  const {
    roomTypes,
    rooms,
    reservations,
    fxRates,
    businessDate,
    usingStarterHotel,
    kpis,
    saveRoomType,
    deleteRoomType,
    saveRoom,
    deleteRoom,
    createReservation,
    checkInGuest,
    moveRoom,
    cancelReservation,
    roomBookingRequests,
    confirmBookingRequest,
    declineBookingRequest,
    syncStarterHotelData,
  } = useHotel();

  const [tab, setTab] = useState<FrontDeskTab>('rack');
  const [floorFilter, setFloorFilter] = useState<number | 'all'>('all');
  const [folioRes, setFolioRes] = useState<HotelReservation | null>(null);
  const [grcRes, setGrcRes] = useState<HotelReservation | null>(null);
  const [grcKycOverride, setGrcKycOverride] = useState<Partial<GuestKycRecord> | undefined>(undefined);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [checkInTarget, setCheckInTarget] = useState<HotelReservation | null>(null);
  const [moveTarget, setMoveTarget] = useState<HotelReservation | null>(null);

  // New Booking Form state
  const [bRoomId, setBRoomId] = useState(rooms[0]?.id || '');
  const [bGuestName, setBGuestName] = useState('');
  const [bPhone, setBPhone] = useState('');
  const [bNationality, setBNationality] = useState('Nepali');
  const [bIsForeign, setBIsForeign] = useState(false);
  const [bSource, setBSource] = useState<BookingSource>('direct');
  const [bExtRef, setBExtRef] = useState('');
  const [bCommPct, setBCommPct] = useState(0);
  const [bCheckIn, setBCheckIn] = useState(businessDate);
  const [bCheckOut, setBCheckOut] = useState(addDaysIso(businessDate, 2));
  const [bAdults, setBAdults] = useState(2);
  const [bChildren, setBChildren] = useState(0);
  const [bExtraBeds, setBExtraBeds] = useState(0);
  const [bMealPlan, setBMealPlan] = useState<MealPlan>('CP');
  const [bAdvance, setBAdvance] = useState(0);
  const [bGroupName, setBGroupName] = useState('');
  const [bAgencyId, setBAgencyId] = useState('');
  const [bCurrency, setBCurrency] = useState<'NPR' | 'USD' | 'EUR' | 'INR' | 'GBP'>('NPR');
  const [bNotes, setBNotes] = useState('');
  const [bImmediate, setBImmediate] = useState(false);

  // KYC Check-In Form state
  const [kIdType, setKIdType] = useState<IdDocType>('Citizenship');
  const [kIdNum, setKIdNum] = useState('');
  const [kVisaNo, setKVisaNo] = useState('');
  const [kVisaExp, setKVisaExp] = useState('');
  const [kEntryPort, setKEntryPort] = useState('TIA Kathmandu');
  const [kFrom, setKFrom] = useState('');
  const [kTo, setKTo] = useState('');
  const [kPurpose, setKPurpose] = useState<'Tourism' | 'Trekking' | 'Business' | 'Pilgrimage' | 'Family' | 'Other'>('Tourism');
  const [kVehicle, setKVehicle] = useState('');

  // Setup Room Type / Room forms
  const [rtName, setRtName] = useState('');
  const [rtCode, setRtCode] = useState('');
  const [rtRate, setRtRate] = useState('5000');
  const [rtCp, setRtCp] = useState('600');
  const [rtMap, setRtMap] = useState('1400');
  const [rtAp, setRtAp] = useState('2100');

  const [rmNo, setRmNo] = useState('');
  const [rmFloor, setRmFloor] = useState('1');
  const [rmWing, setRmWing] = useState('Main');
  const [rmTypeId, setRmTypeId] = useState(roomTypes[0]?.id || '');

  const floors = useMemo(
    () => Array.from(new Set(rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [rooms]
  );

  const visibleRooms = useMemo(
    () => rooms.filter((r) => floorFilter === 'all' || r.floor === floorFilter),
    [rooms, floorFilter]
  );

  const tapeDates = useMemo(
    () => Array.from({ length: 14 }, (_, i) => addDaysIso(businessDate, i - 1)),
    [businessDate]
  );

  const selectedRoomObj = rooms.find((r) => r.id === bRoomId) || rooms[0];
  const selectedRoomType = roomTypes.find((rt) => rt.id === selectedRoomObj?.roomTypeId);
  const tariffCalc = selectedRoomType
    ? computeNightlyTariffNpr({
        roomType: selectedRoomType,
        mealPlan: bMealPlan,
        adults: bAdults,
        children: bChildren,
        extraBeds: bExtraBeds,
      })
    : { roomRate: 0, mealRate: 0, extraBedAmt: 0, totalNightly: 0 };
  const bookingNights = calcNights(bCheckIn, bCheckOut);
  const activeFx = bCurrency === 'NPR' ? 1 : fxRates.find((r) => r.code === bCurrency)?.rateToNpr || 1;

  const openNewBooking = (roomId?: string, startDate?: string) => {
    setBRoomId(roomId || rooms[0]?.id || '');
    setBCheckIn(startDate || businessDate);
    setBCheckOut(addDaysIso(startDate || businessDate, 2));
    setBGuestName('');
    setBPhone('');
    setBAdvance(0);
    setBNotes('');
    setBImmediate(false);
    setBookingOpen(true);
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bGuestName.trim() || !bRoomId) return;
    const created = await createReservation({
      roomId: bRoomId,
      guestName: bGuestName,
      guestPhone: bPhone,
      nationality: bNationality,
      isForeign: bIsForeign,
      source: bSource,
      externalRef: bExtRef,
      commissionPct: bCommPct,
      checkInDate: bCheckIn,
      checkOutDate: bCheckOut,
      adults: bAdults,
      children: bChildren,
      extraBeds: bExtraBeds,
      mealPlan: bMealPlan,
      nightlyRateNpr: tariffCalc.totalNightly,
      advancePaid: bAdvance,
      groupName: bGroupName,
      agencyCustomerId: bAgencyId,
      currency: bCurrency,
      exchangeRate: activeFx,
      notes: bNotes,
      immediateCheckIn: bImmediate,
    });
    if (created) {
      setBookingOpen(false);
      if (bImmediate) {
        setCheckInTarget(created);
        setKIdType(created.isForeign ? 'Passport' : 'Citizenship');
      }
    }
  };

  const handleCheckInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInTarget || !kIdNum.trim()) return;
    await checkInGuest(checkInTarget, {
      fullName: checkInTarget.guestName,
      phone: checkInTarget.guestPhone,
      nationality: checkInTarget.nationality,
      isForeign: checkInTarget.isForeign,
      idType: kIdType,
      idNumber: kIdNum.trim(),
      visaNumber: checkInTarget.isForeign ? kVisaNo.trim() || undefined : undefined,
      visaExpiry: checkInTarget.isForeign ? kVisaExp || undefined : undefined,
      entryPort: checkInTarget.isForeign ? kEntryPort.trim() || undefined : undefined,
      comingFrom: kFrom.trim() || undefined,
      goingTo: kTo.trim() || undefined,
      purpose: kPurpose,
      vehicleNo: kVehicle.trim() || undefined,
    });
    setCheckInTarget(null);
    setKIdNum('');
    setKVisaNo('');
  };

  const activeFolioLive = folioRes
    ? reservations.find((r) => r.id === folioRes.id) || folioRes
    : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">Hotel Front Desk &amp; Room Rack</h2>
          <p className="text-sm text-[#4B5B54]">
            Business Date: <span className="font-mono font-semibold text-[#121A16]">{businessDate}</span> (BS{' '}
            {adToBs(new Date(`${businessDate}T00:00:00Z`)).iso}) · 13% VAT-inclusive tariffs
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {usingStarterHotel && (
            <button
              onClick={() => void syncStarterHotelData()}
              className="h-9 px-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold cursor-pointer"
            >
              Sync Starter Rooms to Cloud
            </button>
          )}
          <button
            onClick={() => openNewBooking()}
            className="h-9 px-4 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#065F46] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Booking / Walk-In
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Occupancy', val: `${kpis.occupancyPct}%`, sub: `${kpis.occupiedCount}/${kpis.sellableRooms} rooms`, accent: 'text-[#047857]' },
          { label: 'Arrivals Today', val: String(kpis.arrivalsToday), sub: 'Confirmed check-ins', accent: 'text-[#1D4ED8]' },
          { label: 'Departures', val: String(kpis.departuresToday), sub: 'Due check-out', accent: 'text-[#B45309]' },
          { label: 'In-House Guests', val: String(kpis.inHouseGuests), sub: `B:${kpis.mealForecast.breakfastPax} L:${kpis.mealForecast.lunchPax} D:${kpis.mealForecast.dinnerPax}`, accent: 'text-[#121A16]' },
          { label: 'ADR', val: formatMoney(kpis.adr), sub: 'Avg Daily Rate', accent: 'text-[#121A16]' },
          { label: 'RevPAR', val: formatMoney(kpis.revpar), sub: 'Rev / Avail Room', accent: 'text-[#047857]' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#DCE3DF] rounded-xl p-3.5">
            <p className="text-[11px] text-[#6D7D76]">{k.label}</p>
            <p className={`font-mono text-lg font-bold tabular-nums mt-0.5 ${k.accent}`}>{k.val}</p>
            <p className="text-[10px] text-[#6D7D76] mt-0.5 truncate">{k.sub}</p>
          </div>
        ))}
      </div>

      {roomBookingRequests.filter((r) => r.status === 'pending').length > 0 && (
        <div className="bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-[#065F46]">
              Pending Online Room Requests ({roomBookingRequests.filter((r) => r.status === 'pending').length})
            </h3>
            <span className="text-[11px] text-[#047857]">Direct Storefront · Zero Commission</span>
          </div>
          <div className="grid md:grid-cols-2 gap-2.5">
            {roomBookingRequests
              .filter((r) => r.status === 'pending')
              .map((req) => (
                <div
                  key={req.id}
                  className="bg-white border border-[#DCE3DF] rounded-lg p-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-bold text-[#121A16] truncate">
                      {req.guestName} · <span className="font-mono text-[#047857]">{req.guestPhone}</span>
                    </p>
                    <p className="text-[#4B5B54]">
                      {req.roomTypeName} · {req.checkInDate} &rarr; {req.checkOutDate} ({req.nights}N · {req.mealPlan})
                    </p>
                    <p className="font-mono text-[11px] text-[#6D7D76]">
                      {req.adults}A{req.children > 0 ? `+${req.children}C` : ''} · Est. {formatMoney(req.estimatedTotalNpr)}
                      {req.notes ? ` · "${req.notes}"` : ''}
                    </p>
                    {req.advancePaymentRef && (
                      <p className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-mono text-[10px] font-bold">
                        QR Advance: {(req.advancePaymentMethod || 'fonepay').toUpperCase()}
                        {req.advanceAmount ? ` ${formatMoney(req.advanceAmount)}` : ''} · Ref {req.advancePaymentRef}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => void confirmBookingRequest(req)}
                      className="px-3 py-1.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
                    >
                      Confirm &amp; Assign
                    </button>
                    <button
                      onClick={() => void declineBookingRequest(req.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] text-[#B91C1C] font-medium hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1.5 bg-white border border-[#DCE3DF] p-1 rounded-xl">
          {(
            [
              ['rack', 'Room Rack', BedDouble],
              ['tape', '14-Day Tape Chart', CalendarDays],
              ['groups', 'Group Billing', Building2],
              ['concierge', 'Concierge & Tours', Compass],
              ['setup', 'Rooms & Tariffs', Settings2],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                tab === id ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:bg-[#F6F8F7]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>

        {tab === 'rack' && (
          <div className="flex gap-1">
            <button
              onClick={() => setFloorFilter('all')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                floorFilter === 'all' ? 'bg-[#121A16] text-white border-[#121A16]' : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
              }`}
            >
              All Floors
            </button>
            {floors.map((fl) => (
              <button
                key={fl}
                onClick={() => setFloorFilter(fl)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                  floorFilter === fl ? 'bg-[#121A16] text-white border-[#121A16]' : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                }`}
              >
                Floor {fl}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1: ROOM RACK */}
      {tab === 'rack' && (
        <div className="space-y-5">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {visibleRooms.map((room) => {
              const st = ROOM_STATUS_STYLE[room.status];
              const rt = roomTypes.find((t) => t.id === room.roomTypeId);
              const activeRes = reservations.find(
                (r) =>
                  r.roomId === room.id &&
                  (r.status === 'checked_in' ||
                    (r.status === 'confirmed' && r.checkInDate <= businessDate))
              );
              return (
                <div
                  key={room.id}
                  className={`rounded-xl border p-4 bg-white flex flex-col justify-between gap-3 ${st.border}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xl font-bold text-[#121A16]">#{room.roomNumber}</p>
                      <p className="text-[11px] font-medium text-[#4B5B54]">{rt?.name || 'Room'}</p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${st.bg} ${st.text} ${st.border}`}>
                      {st.label}
                    </span>
                  </div>

                  {activeRes ? (
                    <div className="p-2.5 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] space-y-1 text-[11px]">
                      <p className="font-semibold text-[#121A16] truncate">{activeRes.guestName}</p>
                      <p className="font-mono text-[#6D7D76]">
                        {activeRes.mealPlan} · {activeRes.checkInDate.slice(5)} → {activeRes.checkOutDate.slice(5)}
                      </p>
                      <p className="text-[#047857] font-mono font-semibold">
                        {formatMoney(activeRes.nightlyRateNpr)}/nt
                      </p>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#6D7D76]">
                      {room.maintenanceNote ? (
                        <p className="text-[#B91C1C] font-medium">{room.maintenanceNote}</p>
                      ) : (
                        <p>
                          Base: <span className="font-mono font-semibold text-[#121A16]">{formatMoney(rt?.baseRateNpr || 0)}</span>/nt
                        </p>
                      )}
                      <p className="mt-0.5">Floor {room.floor} · {room.wing} Wing</p>
                    </div>
                  )}

                  <div className="flex gap-1.5 pt-1 border-t border-[#DCE3DF]">
                    {activeRes?.status === 'checked_in' ? (
                      <>
                        <button
                          onClick={() => setFolioRes(activeRes)}
                          className="flex-1 h-8 rounded-lg bg-[#047857] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Folio / Bill
                        </button>
                        <button
                          onClick={() => setMoveTarget(activeRes)}
                          title="Move Room"
                          className="w-8 h-8 rounded-lg border border-[#DCE3DF] inline-flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5 text-[#4B5B54]" />
                        </button>
                      </>
                    ) : activeRes?.status === 'confirmed' ? (
                      <button
                        onClick={() => {
                          setCheckInTarget(activeRes);
                          setKIdType(activeRes.isForeign ? 'Passport' : 'Citizenship');
                        }}
                        className="flex-1 h-8 rounded-lg bg-[#1D4ED8] text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <KeyRound className="w-3 h-3" />
                        Check In (KYC)
                      </button>
                    ) : (
                      <button
                        onClick={() => openNewBooking(room.id)}
                        disabled={room.status === 'ooo'}
                        className="flex-1 h-8 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-[#121A16] text-[11px] font-semibold hover:border-[#047857] hover:text-[#047857] disabled:opacity-40 cursor-pointer"
                      >
                        + Book Room
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Upcoming & Active Reservations List */}
          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#121A16]">
                Reservations &amp; In-House Stays ({reservations.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <tr>
                    <th className="text-left px-4 py-2.5 font-medium">Ref / Guest</th>
                    <th className="text-left px-3 py-2.5 font-medium">Room</th>
                    <th className="text-left px-3 py-2.5 font-medium">Dates (AD/BS)</th>
                    <th className="text-left px-3 py-2.5 font-medium">Plan &amp; Source</th>
                    <th className="text-right px-3 py-2.5 font-medium">Rate/Night</th>
                    <th className="text-left px-3 py-2.5 font-medium">Status</th>
                    <th className="text-right px-4 py-2.5 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE3DF]">
                  {reservations.slice(0, 20).map((res) => (
                    <tr key={res.id} className="hover:bg-[#F6F8F7]">
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-[#121A16]">{res.guestName}</p>
                        <p className="font-mono text-[10px] text-[#6D7D76]">
                          {res.reservationNo} · {res.nationality}
                          {res.groupName ? ` · ${res.groupName}` : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold">#{res.roomNumber}</td>
                      <td className="px-3 py-2.5 font-mono text-[11px]">
                        <div>{res.checkInDate} → {res.checkOutDate}</div>
                        <div className="text-[10px] text-[#6D7D76]">BS {res.checkInBs || '—'} · {res.nights}N</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className="font-mono font-bold text-[#047857]">{res.mealPlan}</span>
                        <span className="text-[10px] text-[#6D7D76] block">
                          {BOOKING_SOURCE_INFO[res.source].label}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold">
                        {formatMoney(res.nightlyRateNpr)}
                      </td>
                      <td className="px-3 py-2.5 capitalize">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            res.status === 'checked_in'
                              ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                              : res.status === 'confirmed'
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : res.status === 'checked_out'
                                  ? 'bg-[#F3F4F6] text-[#4B5563]'
                                  : 'bg-[#FEF2F2] text-[#B91C1C]'
                          }`}
                        >
                          {res.status.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-right space-x-1 whitespace-nowrap">
                        {res.status === 'confirmed' && (
                          <>
                            <button
                              onClick={() => {
                                setCheckInTarget(res);
                                setKIdType(res.isForeign ? 'Passport' : 'Citizenship');
                              }}
                              className="px-2.5 py-1 rounded bg-[#1D4ED8] text-white text-[11px] font-semibold cursor-pointer"
                            >
                              Check In
                            </button>
                            <a
                              href={buildWhatsAppBookingConfirmUrl(
                                res,
                                roomTypes.find((rt) => rt.id === res.roomTypeId)?.name || 'Room',
                                settings,
                                formatMoney
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Send WhatsApp Booking Confirmation"
                              className="inline-flex items-center justify-center p-1.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#047857] hover:text-white align-middle"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                            <button
                              onClick={() => void cancelReservation(res)}
                              className="px-2 py-1 rounded border border-[#FECACA] text-[#B91C1C] text-[11px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {res.status === 'checked_in' && (
                          <a
                            href={buildWhatsAppCheckInWelcomeUrl(res, settings)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Send WhatsApp Wi-Fi & Concierge Welcome"
                            className="inline-flex items-center justify-center p-1.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#047857] hover:text-white align-middle"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        )}
                        {(res.status === 'confirmed' || res.status === 'checked_in') && (
                          <button
                            onClick={() => setGrcRes(res)}
                            title="Printable A4 Registration Card (GRC)"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[#DCE3DF] bg-white text-[11px] font-medium hover:border-[#047857] hover:text-[#047857] cursor-pointer"
                          >
                            <FileText className="w-3 h-3" />
                            GRC
                          </button>
                        )}
                        <button
                          onClick={() => setFolioRes(res)}
                          className="px-2.5 py-1 rounded border border-[#DCE3DF] bg-white text-[11px] font-semibold hover:border-[#047857] cursor-pointer"
                        >
                          Folio
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: 14-DAY TAPE CHART */}
      {tab === 'tape' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
          <table className="w-full text-[11px] min-w-[980px]">
            <thead>
              <tr className="bg-[#F6F8F7] border-b border-[#DCE3DF]">
                <th className="sticky left-0 z-10 bg-[#F6F8F7] text-left px-3 py-2.5 w-32 font-semibold border-r border-[#DCE3DF]">
                  Room
                </th>
                {tapeDates.map((d) => {
                  const isToday = d === businessDate;
                  const bs = adToBs(new Date(`${d}T00:00:00Z`)).iso.slice(5);
                  return (
                    <th
                      key={d}
                      className={`px-1 py-2 text-center font-mono border-r border-[#DCE3DF] ${
                        isToday ? 'bg-[#ECFDF5] text-[#047857]' : 'text-[#4B5B54]'
                      }`}
                    >
                      <div className="font-bold">{d.slice(5)}</div>
                      <div className="text-[9px] font-normal opacity-80">BS {bs}</div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {rooms.map((room) => (
                <tr key={room.id}>
                  <td className="sticky left-0 z-10 bg-white px-3 py-2 border-r border-[#DCE3DF]">
                    <p className="font-mono font-bold text-[#121A16]">#{room.roomNumber}</p>
                    <p className="text-[9px] text-[#6D7D76] truncate">
                      {roomTypes.find((rt) => rt.id === room.roomTypeId)?.code || 'RM'}
                    </p>
                  </td>
                  {tapeDates.map((d) => {
                    const hit = reservations.find(
                      (r) =>
                        r.roomId === room.id &&
                        (r.status === 'confirmed' || r.status === 'checked_in') &&
                        d >= r.checkInDate &&
                        d < r.checkOutDate
                    );
                    if (hit) {
                      const isStart = d === hit.checkInDate;
                      return (
                        <td
                          key={d}
                          onClick={() => setFolioRes(hit)}
                          className={`px-1 py-2 border-r border-[#DCE3DF] cursor-pointer ${
                            hit.status === 'checked_in'
                              ? 'bg-[#DBEAFE] text-[#1E40AF]'
                              : 'bg-[#D1FAE5] text-[#065F46]'
                          }`}
                          title={`${hit.guestName} (${hit.mealPlan})`}
                        >
                          <div className="truncate font-semibold text-[10px]">
                            {isStart ? hit.guestName.split(' ')[0] : '•'}
                          </div>
                        </td>
                      );
                    }
                    return (
                      <td
                        key={d}
                        onClick={() => room.status !== 'ooo' && openNewBooking(room.id, d)}
                        className={`border-r border-[#DCE3DF] ${
                          room.status === 'ooo'
                            ? 'bg-[#FEF2F2]/60'
                            : 'hover:bg-[#ECFDF5]/60 cursor-pointer'
                        }`}
                      />
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: GROUP & AGENCY MASTER BILLING */}
      {tab === 'groups' && <GroupBillingPanel />}
      {tab === 'concierge' && <ConciergeDeskPanel />}

      {/* TAB 4: ROOMS & TARIFFS SETUP */}
      {tab === 'setup' && (
        <div className="grid lg:grid-cols-2 gap-5">
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
            <h3 className="font-display font-bold text-sm text-[#121A16]">Room Types &amp; Meal Plan Rates (NPR)</h3>
            <div className="divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
              {roomTypes.map((rt: RoomType) => (
                <div key={rt.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#121A16]">
                      {rt.code} · {rt.name}
                    </p>
                    <p className="font-mono text-[10px] text-[#6D7D76]">
                      EP: {formatMoney(rt.baseRateNpr)} · +CP: {rt.cpAddon} · +MAP: {rt.mapAddon} · +AP: {rt.apAddon}
                    </p>
                  </div>
                  <button
                    onClick={() => void deleteRoomType(rt.id)}
                    className="p-1.5 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rtName.trim() || !rtCode.trim()) return;
                void saveRoomType({
                  code: rtCode.trim().toUpperCase(),
                  name: rtName.trim(),
                  baseRateNpr: Number(rtRate) || 4500,
                  extraBedRate: 1200,
                  maxAdults: 2,
                  maxChildren: 1,
                  cpAddon: Number(rtCp) || 500,
                  mapAddon: Number(rtMap) || 1200,
                  apAddon: Number(rtAp) || 1900,
                  amenities: 'Wi-Fi, Hot Shower, A/C',
                });
                setRtName('');
                setRtCode('');
              }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <input value={rtCode} onChange={(e) => setRtCode(e.target.value)} placeholder="Code (e.g. SUP)" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono uppercase" />
              <input value={rtName} onChange={(e) => setRtName(e.target.value)} placeholder="Type Name" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
              <input type="number" value={rtRate} onChange={(e) => setRtRate(e.target.value)} placeholder="Base EP Rate" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" value={rtCp} onChange={(e) => setRtCp(e.target.value)} placeholder="CP / pax" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" value={rtMap} onChange={(e) => setRtMap(e.target.value)} placeholder="MAP / pax" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" value={rtAp} onChange={(e) => setRtAp(e.target.value)} placeholder="AP / pax" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <button type="submit" className="col-span-2 h-9 rounded-lg bg-[#047857] text-white font-semibold cursor-pointer">
                Add / Update Room Type
              </button>
            </form>
          </div>

          <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
            <h3 className="font-display font-bold text-sm text-[#121A16]">Physical Room Inventory ({rooms.length})</h3>
            <div className="max-h-64 overflow-y-auto divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
              {rooms.map((rm) => (
                <div key={rm.id} className="px-3 py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono font-bold text-[#121A16]">#{rm.roomNumber}</span>
                    <span className="text-[#6D7D76] ml-2">
                      Floor {rm.floor} · {rm.wing} · {roomTypes.find((rt) => rt.id === rm.roomTypeId)?.code}
                    </span>
                  </div>
                  <button
                    onClick={() => void deleteRoom(rm.id)}
                    className="p-1 text-[#B91C1C] hover:bg-[#FEF2F2] rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!rmNo.trim()) return;
                void saveRoom({
                  roomNumber: rmNo.trim(),
                  floor: Number(rmFloor) || 1,
                  wing: rmWing.trim() || 'Main',
                  roomTypeId: rmTypeId || roomTypes[0]?.id || 'RT_STD',
                  status: 'clean',
                });
                setRmNo('');
              }}
              className="grid grid-cols-2 gap-2 text-xs"
            >
              <input value={rmNo} onChange={(e) => setRmNo(e.target.value)} placeholder="Room # (e.g. 205)" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input type="number" value={rmFloor} onChange={(e) => setRmFloor(e.target.value)} placeholder="Floor" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              <input value={rmWing} onChange={(e) => setRmWing(e.target.value)} placeholder="Wing" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
              <select value={rmTypeId} onChange={(e) => setRmTypeId(e.target.value)} className="h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                {roomTypes.map((rt) => (
                  <option key={rt.id} value={rt.id}>{rt.code} · {rt.name}</option>
                ))}
              </select>
              <button type="submit" className="col-span-2 h-9 rounded-lg bg-[#047857] text-white font-semibold cursor-pointer">
                Add Room
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Room Folio Slide-over Drawer */}
      {activeFolioLive && (
        <RoomFolioDrawer reservation={activeFolioLive} onClose={() => setFolioRes(null)} />
      )}

      {/* New Reservation / Walk-In Modal */}
      {bookingOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleSubmitBooking(e)}
            className="w-full max-w-xl bg-white rounded-xl border border-[#DCE3DF] overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16]">New Hotel Reservation / Walk-In</h3>
              <button type="button" onClick={() => setBookingOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Room *</label>
                <select value={bRoomId} onChange={(e) => setBRoomId(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                  {rooms.filter((r) => r.status !== 'ooo').map((r) => (
                    <option key={r.id} value={r.id}>
                      #{r.roomNumber} · {roomTypes.find((rt) => rt.id === r.roomTypeId)?.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Meal Plan (EP/CP/MAP/AP)</label>
                <select value={bMealPlan} onChange={(e) => setBMealPlan(e.target.value as MealPlan)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                  {(['EP', 'CP', 'MAP', 'AP'] as MealPlan[]).map((mp) => (
                    <option key={mp} value={mp}>{MEAL_PLAN_INFO[mp].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Guest Full Name *</label>
                <input required value={bGuestName} onChange={(e) => setBGuestName(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]" />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Phone</label>
                <input value={bPhone} onChange={(e) => setBPhone(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Check-In (AD)</label>
                <input type="date" value={bCheckIn} onChange={(e) => setBCheckIn(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Check-Out (AD)</label>
                <input type="date" value={bCheckOut} onChange={(e) => setBCheckOut(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Booking Source / OTA</label>
                <select
                  value={bSource}
                  onChange={(e) => {
                    const s = e.target.value as BookingSource;
                    setBSource(s);
                    setBCommPct(BOOKING_SOURCE_INFO[s].defaultCommissionPct);
                  }}
                  className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white"
                >
                  {(Object.keys(BOOKING_SOURCE_INFO) as BookingSource[]).map((s) => (
                    <option key={s} value={s}>{BOOKING_SOURCE_INFO[s].label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">OTA Ref / Comm %</label>
                <div className="flex gap-1.5">
                  <input value={bExtRef} onChange={(e) => setBExtRef(e.target.value)} placeholder="Ref #" className="flex-1 h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
                  <input type="number" min={0} max={50} value={bCommPct} onChange={(e) => setBCommPct(Number(e.target.value) || 0)} className="w-16 h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10px] text-[#6D7D76]">Adults</label>
                  <input type="number" min={1} max={8} value={bAdults} onChange={(e) => setBAdults(Number(e.target.value) || 1)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] text-[#6D7D76]">Child</label>
                  <input type="number" min={0} max={6} value={bChildren} onChange={(e) => setBChildren(Number(e.target.value) || 0)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
                </div>
                <div>
                  <label className="block text-[10px] text-[#6D7D76]">Ex. Bed</label>
                  <input type="number" min={0} max={3} value={bExtraBeds} onChange={(e) => setBExtraBeds(Number(e.target.value) || 0)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Nationality &amp; Quote FX</label>
                <div className="flex gap-1.5">
                  <input value={bNationality} onChange={(e) => setBNationality(e.target.value)} className="flex-1 h-9 px-2 rounded-lg border border-[#DCE3DF]" />
                  <select value={bCurrency} onChange={(e) => setBCurrency(e.target.value as typeof bCurrency)} className="w-20 h-9 px-1 rounded-lg border border-[#DCE3DF] bg-white font-mono">
                    <option value="NPR">NPR</option>
                    {fxRates.map((fx) => <option key={fx.code} value={fx.code}>{fx.code}</option>)}
                  </select>
                </div>
                <label className="inline-flex items-center gap-1.5 mt-1 text-[11px] text-[#4B5B54] cursor-pointer">
                  <input type="checkbox" checked={bIsForeign} onChange={(e) => setBIsForeign(e.target.checked)} />
                  Foreign / SAARC Guest (Passport + Visa)
                </label>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Advance Deposit (बैना NPR)</label>
                <input type="number" min={0} value={bAdvance} onChange={(e) => setBAdvance(Number(e.target.value) || 0)} className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono" />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Group / Agency (City Ledger)</label>
                <select value={bAgencyId} onChange={(e) => setBAgencyId(e.target.value)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                  <option value="">Individual Guest</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="sm:col-span-2">
                <input value={bGroupName} onChange={(e) => setBGroupName(e.target.value)} placeholder="Group / Trek Team name (optional — auto-splits to Master Agency folio)" className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]" />
              </div>
              <div className="sm:col-span-2">
                <input value={bNotes} onChange={(e) => setBNotes(e.target.value)} placeholder="Special requests / arrival time notes..." className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]" />
              </div>
              <div className="sm:col-span-2 p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between">
                <div>
                  <p className="text-[#047857] font-bold">
                    {formatMoney(tariffCalc.totalNightly)} / night × {bookingNights} nights
                  </p>
                  <p className="text-[10px] text-[#065F46]">
                    Est. Stay Total: {formatMoney(tariffCalc.totalNightly * bookingNights)}
                    {bCurrency !== 'NPR' ? ` (~${bCurrency} ${((tariffCalc.totalNightly * bookingNights) / activeFx).toFixed(2)})` : ''}
                  </p>
                </div>
                <label className="inline-flex items-center gap-1.5 font-semibold text-[#047857] cursor-pointer">
                  <input type="checkbox" checked={bImmediate} onChange={(e) => setBImmediate(e.target.checked)} />
                  Check In Now
                </label>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#DCE3DF] flex justify-end gap-2 bg-[#F6F8F7]">
              <button type="button" onClick={() => setBookingOpen(false)} className="h-9 px-4 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-[#047857] text-white text-xs font-semibold cursor-pointer">
                {bImmediate ? 'Confirm & Check In' : 'Confirm Reservation'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* KYC Check-In Modal */}
      {checkInTarget && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/45 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleCheckInSubmit(e)}
            className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden"
          >
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
              <div>
                <h3 className="font-display font-bold text-[#121A16] flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#047857]" />
                  Guest KYC Check-In · Room #{checkInTarget.roomNumber}
                </h3>
                <p className="text-[11px] text-[#6D7D76]">{checkInTarget.guestName} ({checkInTarget.nationality})</p>
              </div>
              <button type="button" onClick={() => setCheckInTarget(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">ID Document Type</label>
                  <select value={kIdType} onChange={(e) => setKIdType(e.target.value as IdDocType)} className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                    <option value="Citizenship">Citizenship (नागरिकता)</option>
                    <option value="NID">National ID (राष्ट्रिय परिचयपत्र)</option>
                    <option value="Passport">Passport</option>
                    <option value="SAARC ID">SAARC / Voter ID</option>
                    <option value="Driving License">Driving License</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">ID / Passport No *</label>
                  <input required value={kIdNum} onChange={(e) => setKIdNum(e.target.value)} className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
                </div>
              </div>
              {checkInTarget.isForeign && (
                <div className="grid grid-cols-3 gap-2">
                  <input value={kVisaNo} onChange={(e) => setKVisaNo(e.target.value)} placeholder="Visa No" className="h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono" />
                  <input type="date" value={kVisaExp} onChange={(e) => setKVisaExp(e.target.value)} className="h-9 px-1 rounded-lg border border-[#DCE3DF] font-mono text-[10px]" />
                  <input value={kEntryPort} onChange={(e) => setKEntryPort(e.target.value)} placeholder="Entry Port" className="h-9 px-2 rounded-lg border border-[#DCE3DF]" />
                </div>
              )}
              <div className="grid grid-cols-2 gap-2.5">
                <input value={kFrom} onChange={(e) => setKFrom(e.target.value)} placeholder="Coming From" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
                <input value={kTo} onChange={(e) => setKTo(e.target.value)} placeholder="Going Next To" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF]" />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <select value={kPurpose} onChange={(e) => setKPurpose(e.target.value as typeof kPurpose)} className="h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white">
                  <option value="Tourism">Tourism</option>
                  <option value="Trekking">Trekking</option>
                  <option value="Business">Business</option>
                  <option value="Pilgrimage">Pilgrimage</option>
                  <option value="Family">Family</option>
                  <option value="Other">Other</option>
                </select>
                <input value={kVehicle} onChange={(e) => setKVehicle(e.target.value)} placeholder="Vehicle # (optional)" className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono" />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-[#DCE3DF] bg-[#F6F8F7] flex justify-between items-center">
              <button
                type="button"
                onClick={() => {
                  if (!checkInTarget) return;
                  setGrcKycOverride({
                    idType: kIdType,
                    idNumber: kIdNum.trim() || undefined,
                    visaNumber: kVisaNo.trim() || undefined,
                    visaExpiry: kVisaExp || undefined,
                    entryPort: kEntryPort.trim() || undefined,
                    comingFrom: kFrom.trim() || undefined,
                    goingTo: kTo.trim() || undefined,
                    purpose: kPurpose,
                    vehicleNo: kVehicle.trim() || undefined,
                  });
                  setGrcRes(checkInTarget);
                }}
                className="h-9 px-3 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium inline-flex items-center gap-1 hover:border-[#047857] hover:text-[#047857] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Reg. Card (GRC)
              </button>
              <button type="submit" className="h-9 px-5 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <CheckCircle2 className="w-4 h-4" />
                Complete Check-In
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Room Move / Upgrade Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/45 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16]">
                Move Room · #{moveTarget.roomNumber}
              </h3>
              <button onClick={() => setMoveTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-xs text-[#4B5B54]">
              Select a clean vacant room for <strong>{moveTarget.guestName}</strong>. Old room automatically flips to Dirty.
            </p>
            <div className="grid grid-cols-2 gap-2 max-h-60 overflow-y-auto">
              {rooms
                .filter((r) => r.status === 'clean' || r.status === 'inspected')
                .map((target: HotelRoom) => (
                  <button
                    key={target.id}
                    onClick={async () => {
                      await moveRoom(moveTarget, target);
                      setMoveTarget(null);
                    }}
                    className="p-2.5 rounded-lg border border-[#DCE3DF] hover:border-[#047857] hover:bg-[#ECFDF5] text-left text-xs cursor-pointer"
                  >
                    <p className="font-mono font-bold text-[#121A16]">#{target.roomNumber}</p>
                    <p className="text-[10px] text-[#6D7D76]">
                      {roomTypes.find((rt) => rt.id === target.roomTypeId)?.name}
                    </p>
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {grcRes && (
        <GuestGrcModal
          reservation={grcRes}
          kycOverride={grcKycOverride}
          onClose={() => {
            setGrcRes(null);
            setGrcKycOverride(undefined);
          }}
        />
      )}
    </div>
  );
}
