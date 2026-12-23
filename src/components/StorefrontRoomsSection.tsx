import { useMemo, useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { AdvanceQrPaymentBox, type AdvancePaymentSelection } from './AdvanceQrPaymentBox';
import { getRoomTypeImage } from '../data/starterHotel';
import {
  addDaysIso,
  calcNights,
  MEAL_PLAN_INFO,
  todayIsoAd,
} from '../utils/hotel';
import type { MealPlan, PublicRoomType } from '../types';

export function StorefrontRoomsSection() {
  const { settings, formatMoney } = useRestaurant();
  const { publicRoomTypes, submitPublicRoomBooking } = useHotel();

  const [checkIn, setCheckIn] = useState(todayIsoAd());
  const [checkOut, setCheckOut] = useState(addDaysIso(todayIsoAd(), 2));
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);
  const [mealPlan, setMealPlan] = useState<MealPlan>('CP');

  const [selectedRoom, setSelectedRoom] = useState<PublicRoomType | null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [notes, setNotes] = useState('');
  const [advancePay, setAdvancePay] = useState<AdvancePaymentSelection>({
    enabled: false,
    method: 'fonepay',
    reference: '',
    amount: 0,
  });
  const [submitting, setSubmitting] = useState(false);
  const [bookedRef, setBookedRef] = useState<string | null>(null);

  const nights = useMemo(() => Math.max(1, calcNights(checkIn, checkOut)), [checkIn, checkOut]);

  if (settings.propertyMode === 'restaurant' || publicRoomTypes.length === 0) return null;

  const nightlyWithPlan = (rt: PublicRoomType) => {
    const addon =
      mealPlan === 'CP'
        ? rt.cpAddon
        : mealPlan === 'MAP'
          ? rt.mapAddon
          : mealPlan === 'AP'
            ? rt.apAddon
            : 0;
    return rt.baseRateNpr + addon;
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom || !guestName.trim() || !guestPhone.trim()) return;
    setSubmitting(true);
    try {
      const estTotal = nightlyWithPlan(selectedRoom) * nights;
      const req = await submitPublicRoomBooking({
        guestName,
        guestPhone,
        guestEmail: guestEmail || undefined,
        roomTypeId: selectedRoom.id,
        roomTypeName: selectedRoom.name,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        adults,
        children,
        mealPlan,
        estimatedTotalNpr: estTotal,
        advancePaymentMethod: advancePay.enabled && advancePay.reference.trim() ? advancePay.method : undefined,
        advancePaymentRef: advancePay.enabled && advancePay.reference.trim() ? advancePay.reference.trim() : undefined,
        advanceAmount: advancePay.enabled && advancePay.reference.trim() && advancePay.amount > 0 ? advancePay.amount : undefined,
        notes: notes || undefined,
      });
      setBookedRef(req.id);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="rooms" className="max-w-7xl mx-auto px-6 py-16 border-t border-[#DCE3DF] space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#047857] uppercase tracking-wider mb-1">
            Direct Booking · Zero OTA Commission
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#121A16]">
            Stay With Us — Rooms &amp; Suites
          </h2>
          <p className="text-sm text-[#4B5B54] mt-1">
            Check live room availability, choose your meal plan, and send a direct reservation request to our front desk.
          </p>
        </div>

        <div className="text-xs font-mono text-[#4B5B54] bg-white border border-[#DCE3DF] rounded-lg px-3.5 py-2 shrink-0">
          Check-in {settings.checkInTime || '14:00'} · Check-out {settings.checkOutTime || '12:00'}
        </div>
      </div>

      {/* Availability Filter Bar */}
      <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-[#4B5B54] flex items-center gap-1">
            <CalendarDays className="w-3.5 h-3.5 text-[#047857]" /> Check-In
          </span>
          <input
            type="date"
            value={checkIn}
            min={todayIsoAd()}
            onChange={(e) => {
              const v = e.target.value;
              setCheckIn(v);
              if (v >= checkOut) setCheckOut(addDaysIso(v, 1));
            }}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-[#4B5B54] flex items-center gap-1">
            <CalendarDays className="w-3.5 h-3.5 text-[#047857]" /> Check-Out
          </span>
          <input
            type="date"
            value={checkOut}
            min={addDaysIso(checkIn, 1)}
            onChange={(e) => setCheckOut(e.target.value)}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-[#4B5B54] flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-[#047857]" /> Adults
          </span>
          <input
            type="number"
            min={1}
            max={12}
            value={adults}
            onChange={(e) => setAdults(Math.max(1, Number(e.target.value) || 2))}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-medium text-[#4B5B54]">Children</span>
          <input
            type="number"
            min={0}
            max={8}
            value={children}
            onChange={(e) => setChildren(Math.max(0, Number(e.target.value) || 0))}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] font-mono"
          />
        </label>
        <label className="space-y-1 col-span-2 md:col-span-1">
          <span className="font-medium text-[#4B5B54] flex items-center gap-1">
            <Utensils className="w-3.5 h-3.5 text-[#047857]" /> Meal Plan
          </span>
          <select
            value={mealPlan}
            onChange={(e) => setMealPlan(e.target.value as MealPlan)}
            className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
          >
            {(Object.keys(MEAL_PLAN_INFO) as MealPlan[]).map((plan) => (
              <option key={plan} value={plan}>
                {plan} — {MEAL_PLAN_INFO[plan].label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Room Cards Grid */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
        {publicRoomTypes.map((rt) => {
          const nightly = nightlyWithPlan(rt);
          const stayTotal = nightly * nights;
          const amenitiesList = (rt.amenities || '')
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
            .slice(0, 4);
          const avail = Math.max(0, rt.availableNow);

          return (
            <article
              key={rt.id}
              className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden flex flex-col justify-between hover:border-[#047857] transition-colors"
            >
              <div>
                <div className="relative aspect-[4/3] bg-[#EFF4F1] border-b border-[#DCE3DF] overflow-hidden">
                  <img
                    src={getRoomTypeImage(rt.id || rt.code, rt.name)}
                    alt={rt.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                  <span
                    className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md text-[10px] font-semibold border backdrop-blur-sm ${
                      avail > 0
                        ? 'bg-[#ECFDF5]/95 border-[#A7F3D0] text-[#047857]'
                        : 'bg-[#FEF2F2]/95 border-[#FECACA] text-[#B91C1C]'
                    }`}
                  >
                    {avail > 0 ? `${avail} available` : 'Waitlist'}
                  </span>
                </div>
                <div className="p-5 pb-3 space-y-2.5">
                  <div>
                    <h3 className="font-display font-bold text-base text-[#121A16]">{rt.name}</h3>
                    {rt.nameNp && <p className="text-xs text-[#6D7D76]">{rt.nameNp}</p>}
                  </div>

                <p className="text-xs text-[#4B5B54]">
                  Up to {rt.maxAdults} adults{rt.maxChildren > 0 ? ` · ${rt.maxChildren} child` : ''} · {rt.totalUnits} total rooms
                </p>

                {amenitiesList.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {amenitiesList.map((am) => (
                      <span
                        key={am}
                        className="px-2 py-0.5 rounded bg-[#F6F8F7] border border-[#DCE3DF] text-[10px] text-[#4B5B54]"
                      >
                        {am}
                      </span>
                    ))}
                  </div>
                )}
                </div>
              </div>

              <div className="px-5 pb-5 pt-3 border-t border-[#DCE3DF] space-y-3">
                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono font-bold text-lg text-[#047857] tabular-nums">
                      {formatMoney(nightly)}
                    </span>
                    <span className="text-[11px] text-[#6D7D76]">/ night ({mealPlan})</span>
                  </div>
                  <p className="text-[11px] font-mono text-[#4B5B54] tabular-nums">
                    {nights} night{nights > 1 ? 's' : ''} est.: <strong>{formatMoney(stayTotal)}</strong> (VAT incl.)
                  </p>
                </div>
                <button
                  onClick={() => {
                    setSelectedRoom(rt);
                    setBookedRef(null);
                  }}
                  className="w-full h-10 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] transition-colors cursor-pointer"
                >
                  {avail > 0 ? 'Request Direct Booking' : 'Join Waitlist'}
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Direct Booking Request Modal */}
      {selectedRoom && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={getRoomTypeImage(selectedRoom.id || selectedRoom.code, selectedRoom.name)}
                  alt={selectedRoom.name}
                  className="w-12 h-12 rounded-lg object-cover border border-[#DCE3DF] shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-display font-bold text-[#121A16] truncate">Book {selectedRoom.name}</h3>
                  <p className="text-xs font-mono text-[#4B5B54]">
                    {checkIn} &rarr; {checkOut} ({nights}N) · {mealPlan}
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setSelectedRoom(null);
                  setBookedRef(null);
                }}
                className="w-8 h-8 rounded flex items-center justify-center hover:bg-[#EFF4F1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bookedRef ? (
              <div className="p-8 text-center space-y-3">
                <CheckCircle2 className="w-11 h-11 text-[#047857] mx-auto" />
                <h4 className="font-display font-bold text-lg text-[#121A16]">Booking Request Sent</h4>
                <p className="text-xs text-[#4B5B54]">
                  Reference <strong className="font-mono">{bookedRef.slice(-6)}</strong>. Our front desk received your direct request for {selectedRoom.name} ({nights} nights) and will call <strong>{guestPhone}</strong> to confirm.
                </p>
                <button
                  onClick={() => {
                    setSelectedRoom(null);
                    setBookedRef(null);
                    setGuestName('');
                    setGuestPhone('');
                    setGuestEmail('');
                    setNotes('');
                    setAdvancePay({ enabled: false, method: 'fonepay', reference: '', amount: 0 });
                  }}
                  className="w-full py-2.5 rounded-lg bg-[#047857] text-white text-sm font-semibold cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleRequestSubmit(e)} className="p-6 space-y-3 text-xs">
                <div className="p-3 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] flex justify-between items-center">
                  <span className="text-[#047857] font-medium">
                    Estimated Total ({nights}N · {mealPlan})
                  </span>
                  <span className="font-mono font-bold text-sm text-[#047857] tabular-nums">
                    {formatMoney(nightlyWithPlan(selectedRoom) * nights)}
                  </span>
                </div>
                <input
                  required
                  value={guestName}
                  onChange={(e) => setGuestName(e.target.value)}
                  placeholder="Full Name *"
                  className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]"
                />
                <input
                  required
                  type="tel"
                  value={guestPhone}
                  onChange={(e) => setGuestPhone(e.target.value)}
                  placeholder="Phone / WhatsApp Number *"
                  className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => setGuestEmail(e.target.value)}
                  placeholder="Email (optional)"
                  className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]"
                />
                <input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Arrival time, airport pickup, or special requests..."
                  className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF]"
                />
                <AdvanceQrPaymentBox
                  suggestedAmount={Math.round(nightlyWithPlan(selectedRoom) * nights * 0.3)}
                  label="Optional 30% Advance via Fonepay / eSewa QR"
                  value={advancePay}
                  onChange={setAdvancePay}
                />
                <p className="text-[11px] text-[#6D7D76]">
                  No card charged online. 13% VAT included, zero mandatory service charge (voluntary tips only).
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-10 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Sending Request...' : 'Confirm Booking Request'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
