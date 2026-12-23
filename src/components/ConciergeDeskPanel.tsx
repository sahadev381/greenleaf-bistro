import { useEffect, useMemo, useState } from 'react';
import {
  Car,
  CheckCircle2,
  Compass,
  MessageCircle,
  PlaneLanding,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { adToBs } from '../utils/nepal';
import { todayIsoAd } from '../utils/hotel';

export type ConciergeServiceType =
  | 'airport_pickup'
  | 'airport_drop'
  | 'city_tour'
  | 'private_taxi'
  | 'trek_transfer';

export type ConciergeStatus = 'scheduled' | 'dispatched' | 'completed' | 'cancelled';

export interface ConciergeBooking {
  id: string;
  reservationId?: string;
  roomNumber?: string;
  guestName: string;
  guestPhone: string;
  serviceType: ConciergeServiceType;
  title: string;
  pickupDate: string;
  pickupTime: string;
  flightOrRoute: string;
  vehicleNo: string;
  driverName: string;
  driverPhone: string;
  passengers: number;
  amountNpr: number;
  postedToFolio: boolean;
  status: ConciergeStatus;
  notes?: string;
  createdAtIso: string;
}

const STORAGE_KEY = 'greenleaf_concierge_transfers_v1';

const SERVICE_META: Record<
  ConciergeServiceType,
  { label: string; labelNp: string; badge: string }
> = {
  airport_pickup: {
    label: 'Airport Pickup',
    labelNp: 'एयरपोर्ट पिकअप',
    badge: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  },
  airport_drop: {
    label: 'Airport Drop-off',
    labelNp: 'एयरपोर्ट ड्रप',
    badge: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  city_tour: {
    label: 'Sightseeing Tour',
    labelNp: 'घुमफिर टुर',
    badge: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  },
  private_taxi: {
    label: 'Private Taxi / Car',
    labelNp: 'प्राइभेट ट्याक्सी',
    badge: 'bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]',
  },
  trek_transfer: {
    label: 'Trek / Jeep Transfer',
    labelNp: 'ट्रेक / जीप सेवा',
    badge: 'bg-[#FDF2F8] text-[#BE185D] border-[#FBCFE8]',
  },
};

const QUICK_PRESETS: Array<{
  serviceType: ConciergeServiceType;
  title: string;
  route: string;
  amountNpr: number;
}> = [
  { serviceType: 'airport_pickup', title: 'TIA Airport Pickup', route: 'TIA → Hotel', amountNpr: 1800 },
  { serviceType: 'airport_drop', title: 'TIA Airport Drop-off', route: 'Hotel → TIA', amountNpr: 1600 },
  { serviceType: 'city_tour', title: 'Nagarkot Sunrise Tour', route: 'Hotel → Nagarkot → Bhaktapur', amountNpr: 4500 },
  { serviceType: 'city_tour', title: 'Kathmandu Heritage Half-Day', route: 'Pashupati · Boudha · Swayambhu', amountNpr: 3800 },
  { serviceType: 'city_tour', title: 'Chandragiri Cable Car Trip', route: 'Hotel → Thankot → Return', amountNpr: 3200 },
  { serviceType: 'trek_transfer', title: 'Pokhara Private Jeep', route: 'Kathmandu → Pokhara Lakeside', amountNpr: 14500 },
];

function buildStarterTransfers(): ConciergeBooking[] {
  const today = todayIsoAd();
  return [
    {
      id: 'CNC_101',
      reservationId: 'RES_1002',
      roomNumber: '201',
      guestName: 'Sarah Jenkins',
      guestPhone: '+44 7700 900123',
      serviceType: 'city_tour',
      title: 'Nagarkot Sunrise Tour',
      pickupDate: today,
      pickupTime: '05:15',
      flightOrRoute: 'Hotel → Nagarkot Viewpoint → Bhaktapur',
      vehicleNo: 'BA 2 JHA 4421',
      driverName: 'Ram Bahadur Tamang',
      driverPhone: '9841556677',
      passengers: 2,
      amountNpr: 4500,
      postedToFolio: false,
      status: 'scheduled',
      notes: 'Pack takeaway breakfast box for 2.',
      createdAtIso: new Date().toISOString(),
    },
    {
      id: 'CNC_102',
      reservationId: 'RES_1004',
      roomNumber: '202',
      guestName: 'Anjali Shrestha',
      guestPhone: '9801122334',
      serviceType: 'airport_pickup',
      title: 'TIA Airport Pickup',
      pickupDate: today,
      pickupTime: '14:30',
      flightOrRoute: 'Flight U4-608 (Pokhara → TIA)',
      vehicleNo: 'BA 1 YA 8812',
      driverName: 'Deepak Rai',
      driverPhone: '9851122449',
      passengers: 3,
      amountNpr: 1800,
      postedToFolio: false,
      status: 'dispatched',
      notes: 'Name placard at domestic arrival gate.',
      createdAtIso: new Date().toISOString(),
    },
  ];
}

function loadTransfers(): ConciergeBooking[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw) as ConciergeBooking[];
  } catch {
    // Ignore storage issues
  }
  return buildStarterTransfers();
}

function buildWhatsAppLink(phone: string, text: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const normalized = digits.length === 10 && digits.startsWith('9') ? `977${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export function ConciergeDeskPanel() {
  const { settings, formatMoney, notify } = useRestaurant();
  const { reservations, postFolioItem } = useHotel();

  const [bookings, setBookings] = useState<ConciergeBooking[]>(() => loadTransfers());
  const [filterStatus, setFilterStatus] = useState<'all' | ConciergeStatus>('all');
  const [selectedResId, setSelectedResId] = useState('');
  const [serviceType, setServiceType] = useState<ConciergeServiceType>('airport_pickup');
  const [title, setTitle] = useState('TIA Airport Pickup');
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [pickupDate, setPickupDate] = useState(todayIsoAd());
  const [pickupTime, setPickupTime] = useState('10:00');
  const [flightOrRoute, setFlightOrRoute] = useState('TIA → Hotel');
  const [vehicleNo, setVehicleNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [passengers, setPassengers] = useState(2);
  const [amountNpr, setAmountNpr] = useState(1800);
  const [notes, setNotes] = useState('');
  const [postingId, setPostingId] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
    } catch {
      // Ignore quota errors
    }
  }, [bookings]);

  const activeReservations = useMemo(
    () => reservations.filter((r) => r.status === 'checked_in' || r.status === 'confirmed'),
    [reservations]
  );

  const visibleBookings = useMemo(
    () =>
      bookings.filter((b) => filterStatus === 'all' || b.status === filterStatus),
    [bookings, filterStatus]
  );

  const stats = useMemo(() => {
    const active = bookings.filter((b) => b.status !== 'cancelled');
    return {
      scheduled: active.filter((b) => b.status === 'scheduled').length,
      dispatched: active.filter((b) => b.status === 'dispatched').length,
      completed: active.filter((b) => b.status === 'completed').length,
      totalRevenue: active.reduce((s, b) => s + Number(b.amountNpr || 0), 0),
    };
  }, [bookings]);

  const applyReservation = (resId: string) => {
    setSelectedResId(resId);
    const res = activeReservations.find((r) => r.id === resId);
    if (res) {
      setGuestName(res.guestName);
      setGuestPhone(res.guestPhone || '');
      setPassengers(Math.max(1, res.adults + res.children));
    }
  };

  const applyPreset = (p: (typeof QUICK_PRESETS)[number]) => {
    setServiceType(p.serviceType);
    setTitle(p.title);
    setFlightOrRoute(p.route);
    setAmountNpr(p.amountNpr);
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim() || !title.trim()) return;
    const res = activeReservations.find((r) => r.id === selectedResId);
    const next: ConciergeBooking = {
      id: `CNC_${Date.now().toString(36).toUpperCase()}`,
      reservationId: res?.id,
      roomNumber: res?.roomNumber,
      guestName: guestName.trim(),
      guestPhone: guestPhone.trim(),
      serviceType,
      title: title.trim(),
      pickupDate,
      pickupTime,
      flightOrRoute: flightOrRoute.trim(),
      vehicleNo: vehicleNo.trim(),
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
      passengers: Math.max(1, passengers),
      amountNpr: Math.max(0, Number(amountNpr) || 0),
      postedToFolio: false,
      status: 'scheduled',
      notes: notes.trim() || undefined,
      createdAtIso: new Date().toISOString(),
    };
    setBookings((prev) => [next, ...prev]);
    setNotes('');
    setVehicleNo('');
    notify(`Scheduled ${next.title} for ${next.guestName}`);
  };

  const updateStatus = (id: string, status: ConciergeStatus) => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
  };

  const removeBooking = (id: string) => {
    setBookings((prev) => prev.filter((b) => b.id !== id));
  };

  const handlePostToFolio = async (b: ConciergeBooking) => {
    const matchedRes =
      reservations.find((r) => r.id === b.reservationId) ||
      (b.roomNumber ? reservations.find((r) => r.roomNumber === b.roomNumber && r.status === 'checked_in') : undefined);
    if (!matchedRes) {
      notify('Link this transfer to an active guest room to post to folio.', 'crimson');
      return;
    }
    setPostingId(b.id);
    try {
      await postFolioItem({
        reservationId: matchedRes.id,
        roomNumber: matchedRes.roomNumber,
        folioBucket: 'guest_extras',
        category: 'transport',
        description: `Concierge: ${b.title} (${b.pickupDate} ${b.pickupTime})`,
        qty: 1,
        unitPrice: b.amountNpr,
      });
      setBookings((prev) =>
        prev.map((x) => (x.id === b.id ? { ...x, postedToFolio: true } : x))
      );
      notify(`Posted ${formatMoney(b.amountNpr)} to Room #${matchedRes.roomNumber} folio`);
    } finally {
      setPostingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Scheduled / तय गरिएको', value: String(stats.scheduled), tone: 'text-[#047857]' },
          { label: 'Dispatched / पठाइएको', value: String(stats.dispatched), tone: 'text-[#1D4ED8]' },
          { label: 'Completed / सम्पन्न', value: String(stats.completed), tone: 'text-[#121A16]' },
          { label: 'Transfer Revenue / जम्मा आय', value: formatMoney(stats.totalRevenue), tone: 'text-[#047857]' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#DCE3DF] rounded-xl p-4">
            <p className="text-[11px] font-medium text-[#6D7D76]">{k.label}</p>
            <p className={`font-mono text-xl font-bold mt-1 tabular-nums ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {/* Quick Presets & New Booking Form */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-base text-[#121A16] inline-flex items-center gap-2">
              <Compass className="w-4 h-4 text-[#047857]" />
              Concierge, Airport Pickup &amp; Tour Desk · कन्सियर्ज र टुर डेस्क
            </h3>
            <p className="text-xs text-[#6D7D76]">
              Book TIA airport transfers, sightseeing tours, and taxis with driver dispatch &amp; one-click room folio billing.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {QUICK_PRESETS.map((p) => (
            <button
              key={p.title}
              type="button"
              onClick={() => applyPreset(p)}
              className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-[11px] font-medium text-[#121A16] hover:border-[#047857] hover:text-[#047857] cursor-pointer"
            >
              {p.title} · <span className="font-mono font-semibold">{formatMoney(p.amountNpr)}</span>
            </button>
          ))}
        </div>

        <form onSubmit={handleAdd} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2 border-t border-[#DCE3DF]">
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Link Room / कोठा (optional)</label>
            <select
              value={selectedResId}
              onChange={(e) => applyReservation(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
            >
              <option value="">Walk-in / External Guest</option>
              {activeReservations.map((r) => (
                <option key={r.id} value={r.id}>
                  #{r.roomNumber} — {r.guestName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Service Type / सेवा प्रकार</label>
            <select
              value={serviceType}
              onChange={(e) => setServiceType(e.target.value as ConciergeServiceType)}
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
            >
              {(Object.keys(SERVICE_META) as ConciergeServiceType[]).map((key) => (
                <option key={key} value={key}>
                  {SERVICE_META[key].label} ({SERVICE_META[key].labelNp})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Trip / Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="TIA Airport Pickup"
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Rate (NPR) / शुल्क *</label>
            <input
              type="number"
              min={0}
              step={50}
              value={amountNpr}
              onChange={(e) => setAmountNpr(Number(e.target.value) || 0)}
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Guest Name / पाहुनाको नाम *</label>
            <input
              required
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              placeholder="Full name"
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Guest Phone / WhatsApp</label>
            <input
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              placeholder="98XXXXXXXX"
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Date &amp; Time / मिति र समय</label>
            <div className="flex gap-1.5">
              <input
                type="date"
                value={pickupDate}
                onChange={(e) => setPickupDate(e.target.value)}
                className="flex-1 h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono"
              />
              <input
                type="time"
                value={pickupTime}
                onChange={(e) => setPickupTime(e.target.value)}
                className="w-24 h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Flight / Route / रुट</label>
            <input
              value={flightOrRoute}
              onChange={(e) => setFlightOrRoute(e.target.value)}
              placeholder="Flight No. or destination"
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Driver Name / चालक</label>
            <input
              value={driverName}
              onChange={(e) => setDriverName(e.target.value)}
              placeholder="e.g. Ram Tamang"
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF]"
            />
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Driver Phone / चालक फोन</label>
            <input
              value={driverPhone}
              onChange={(e) => setDriverPhone(e.target.value)}
              placeholder="9841XXXXXX"
              className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
            />
          </div>
          <div>
            <label className="block font-medium text-[#4B5B54] mb-1">Vehicle Plate / गाडी नं.</label>
            <div className="flex gap-1.5">
              <input
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value)}
                placeholder="BA 2 JHA 1234"
                className="flex-1 h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
              />
              <input
                type="number"
                min={1}
                max={20}
                value={passengers}
                onChange={(e) => setPassengers(Math.max(1, Number(e.target.value) || 1))}
                title="Passengers"
                className="w-16 h-9 px-2 rounded-lg border border-[#DCE3DF] font-mono"
              />
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              className="w-full h-9 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#065F46] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Transfer / Tour
            </button>
          </div>
          <div className="sm:col-span-2 lg:col-span-4">
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Special notes (luggage count, child seat, takeaway breakfast box, placard name)..."
              className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
            />
          </div>
        </form>
      </div>

      {/* Filter & List */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'scheduled', 'dispatched', 'completed', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize border cursor-pointer ${
                filterStatus === st
                  ? 'bg-[#121A16] text-white border-[#121A16]'
                  : 'bg-white border-[#DCE3DF] text-[#4B5B54] hover:bg-[#F6F8F7]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {visibleBookings.length === 0 ? (
          <div className="bg-white border border-[#DCE3DF] rounded-xl p-10 text-center text-xs text-[#6D7D76]">
            No transfers or tours match this filter.
          </div>
        ) : (
          visibleBookings.map((b) => {
            const meta = SERVICE_META[b.serviceType];
            const bsDate = adToBs(b.pickupDate).iso;
            const driverMsg = `Namaste ${b.driverName || 'Driver'},\n${settings.restaurantName} Dispatch:\nTrip: ${b.title}\nGuest: ${b.guestName}${b.roomNumber ? ` (Room #${b.roomNumber})` : ''}\nTime: ${b.pickupDate} (BS ${bsDate}) at ${b.pickupTime}\nRoute: ${b.flightOrRoute}\nPax: ${b.passengers}${b.notes ? `\nNote: ${b.notes}` : ''}`;
            const guestMsg = `Namaste ${b.guestName},\nYour ${b.title} from ${settings.restaurantName} is ${b.status}.\nPickup: ${b.pickupDate} at ${b.pickupTime}\nRoute: ${b.flightOrRoute}${b.driverName ? `\nDriver: ${b.driverName} (${b.driverPhone || 'Front Desk'})` : ''}${b.vehicleNo ? `\nVehicle: ${b.vehicleNo}` : ''}`;

            return (
              <div
                key={b.id}
                className="bg-white border border-[#DCE3DF] rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border inline-flex items-center gap-1 ${meta.badge}`}>
                      {b.serviceType.includes('airport') ? (
                        <PlaneLanding className="w-3 h-3" />
                      ) : (
                        <Car className="w-3 h-3" />
                      )}
                      {meta.label} · {meta.labelNp}
                    </span>
                    {b.roomNumber && (
                      <span className="px-2 py-0.5 rounded bg-[#F6F8F7] border border-[#DCE3DF] font-mono text-[10px] font-bold">
                        Room #{b.roomNumber}
                      </span>
                    )}
                    {b.postedToFolio && (
                      <span className="px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[10px] font-semibold inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Folio Posted
                      </span>
                    )}
                    <span className="text-[11px] font-mono text-[#6D7D76]">
                      {b.pickupDate} (BS {bsDate}) · {b.pickupTime}
                    </span>
                  </div>
                  <p className="font-display font-bold text-sm text-[#121A16]">
                    {b.title} — <span className="font-normal text-[#4B5B54]">{b.guestName} ({b.passengers} pax)</span>
                  </p>
                  <p className="text-xs text-[#4B5B54]">
                    {b.flightOrRoute}
                    {b.driverName && ` · Driver: ${b.driverName}`}
                    {b.vehicleNo && ` (${b.vehicleNo})`}
                  </p>
                  {b.notes && <p className="text-[11px] text-[#6D7D76] italic">{b.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <span className="font-mono font-bold text-sm text-[#047857] tabular-nums mr-1">
                    {formatMoney(b.amountNpr)}
                  </span>

                  <select
                    value={b.status}
                    onChange={(e) => updateStatus(b.id, e.target.value as ConciergeStatus)}
                    className="h-8 px-2 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-[11px] font-semibold capitalize"
                  >
                    <option value="scheduled">Scheduled</option>
                    <option value="dispatched">Dispatched</option>
                    <option value="completed">Completed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>

                  {!b.postedToFolio && (b.reservationId || b.roomNumber) && b.amountNpr > 0 && (
                    <button
                      type="button"
                      disabled={postingId === b.id}
                      onClick={() => void handlePostToFolio(b)}
                      className="h-8 px-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#D1FAE5] disabled:opacity-50 cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      Post to Folio
                    </button>
                  )}

                  {b.driverPhone && (
                    <a
                      href={buildWhatsAppLink(b.driverPhone, driverMsg)}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-2.5 rounded-lg border border-[#A7F3D0] bg-white text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#ECFDF5]"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Driver WA
                    </a>
                  )}

                  {b.guestPhone && (
                    <a
                      href={buildWhatsAppLink(b.guestPhone, guestMsg)}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-[#121A16] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#F6F8F7]"
                    >
                      <MessageCircle className="w-3 h-3" />
                      Guest WA
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() => removeBooking(b.id)}
                    className="h-8 w-8 rounded-lg border border-[#DCE3DF] text-[#B91C1C] inline-flex items-center justify-center hover:bg-[#FEF2F2] cursor-pointer"
                    title="Delete booking"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
