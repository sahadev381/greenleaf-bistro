import type {
  BookingSource,
  FolioCategory,
  FolioItem,
  GuestKycRecord,
  HotelReservation,
  HotelRoom,
  MealPlan,
  RoomStatus,
  RoomType,
} from '../types';

export const MEAL_PLAN_INFO: Record<
  MealPlan,
  { label: string; short: string; desc: string; descNp: string; meals: { b: boolean; l: boolean; d: boolean } }
> = {
  EP: {
    label: 'EP · Room Only',
    short: 'EP',
    desc: 'Room only — no meals included',
    descNp: 'कोठा मात्र',
    meals: { b: false, l: false, d: false },
  },
  CP: {
    label: 'CP · Bed & Breakfast',
    short: 'CP',
    desc: 'Room + daily Breakfast',
    descNp: 'कोठा + बिहानको नास्ता',
    meals: { b: true, l: false, d: false },
  },
  MAP: {
    label: 'MAP · Half Board',
    short: 'MAP',
    desc: 'Room + Breakfast + Lunch or Dinner',
    descNp: 'कोठा + नास्ता + १ छाक खाना',
    meals: { b: true, l: false, d: true },
  },
  AP: {
    label: 'AP · Full Board',
    short: 'AP',
    desc: 'Room + Breakfast + Lunch + Dinner',
    descNp: 'कोठा + ३ छाक खाना',
    meals: { b: true, l: true, d: true },
  },
};

export const BOOKING_SOURCE_INFO: Record<
  BookingSource,
  { label: string; defaultCommissionPct: number }
> = {
  direct: { label: 'Direct / Website', defaultCommissionPct: 0 },
  walk_in: { label: 'Walk-In', defaultCommissionPct: 0 },
  phone: { label: 'Phone / WhatsApp', defaultCommissionPct: 0 },
  booking_com: { label: 'Booking.com', defaultCommissionPct: 15 },
  agoda: { label: 'Agoda', defaultCommissionPct: 16 },
  makemytrip: { label: 'MakeMyTrip', defaultCommissionPct: 18 },
  expedia: { label: 'Expedia', defaultCommissionPct: 15 },
  travel_agent: { label: 'Travel / Trek Agency', defaultCommissionPct: 10 },
  corporate: { label: 'Corporate', defaultCommissionPct: 0 },
};

export const ROOM_STATUS_STYLE: Record<
  RoomStatus,
  { label: string; labelNp: string; bg: string; text: string; border: string; dot: string }
> = {
  clean: {
    label: 'Clean',
    labelNp: 'सफा',
    bg: 'bg-[#ECFDF5]',
    text: 'text-[#047857]',
    border: 'border-[#A7F3D0]',
    dot: 'bg-[#047857]',
  },
  inspected: {
    label: 'Inspected',
    labelNp: 'तयार',
    bg: 'bg-[#ECFDF5]',
    text: 'text-[#065F46]',
    border: 'border-[#6EE7B7]',
    dot: 'bg-[#059669]',
  },
  occupied: {
    label: 'Occupied',
    labelNp: 'अतिथि बसेको',
    bg: 'bg-[#EFF6FF]',
    text: 'text-[#1D4ED8]',
    border: 'border-[#BFDBFE]',
    dot: 'bg-[#1D4ED8]',
  },
  dirty: {
    label: 'Dirty',
    labelNp: 'फोहोर / सफाइ बाँकी',
    bg: 'bg-[#FFFBEB]',
    text: 'text-[#B45309]',
    border: 'border-[#FDE68A]',
    dot: 'bg-[#D97706]',
  },
  ooo: {
    label: 'Out of Order',
    labelNp: 'मर्मत (बन्द)',
    bg: 'bg-[#FEF2F2]',
    text: 'text-[#B91C1C]',
    border: 'border-[#FECACA]',
    dot: 'bg-[#B91C1C]',
  },
  oos: {
    label: 'Out of Service',
    labelNp: 'अस्थायी बन्द',
    bg: 'bg-[#F3F4F6]',
    text: 'text-[#4B5563]',
    border: 'border-[#D1D5DB]',
    dot: 'bg-[#6B7280]',
  },
};

export const FOLIO_CATEGORY_LABELS: Record<FolioCategory, string> = {
  room_rent: 'Room Tariff',
  meal_plan: 'Meal Plan Package',
  pos_fb: 'Restaurant / Bar POS',
  room_service: 'Room Service',
  minibar: 'Minibar',
  laundry: 'Laundry Service',
  spa: 'Spa & Wellness',
  transport: 'Airport / Cab Transfer',
  extra_bed: 'Extra Bed',
  banquet: 'Banquet / Hall',
  misc: 'Miscellaneous',
  advance_deposit: 'Advance Deposit (बैना)',
  payment: 'Payment Received',
  discount: 'Discount / Adjustment',
};

export const MINIBAR_QUICK_ITEMS: Array<{ name: string; price: number }> = [
  { name: 'Mineral Water (1L)', price: 80 },
  { name: 'Coca-Cola / Sprite Can', price: 150 },
  { name: 'Local Craft Beer', price: 450 },
  { name: 'Pringles / Chips', price: 280 },
  { name: 'Cashew / Mixed Nuts', price: 350 },
  { name: 'Chocolate Bar', price: 180 },
  { name: 'Laundry — Shirt/Trouser', price: 200 },
  { name: 'Laundry — Full Bag (1kg)', price: 450 },
];

export function todayIsoAd(): string {
  return new Date().toISOString().slice(0, 10);
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + days));
  return dt.toISOString().slice(0, 10);
}

export function calcNights(checkInDate: string, checkOutDate: string): number {
  const a = new Date(`${checkInDate}T00:00:00Z`).getTime();
  const b = new Date(`${checkOutDate}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 1;
  return Math.max(1, Math.round((b - a) / 86_400_000));
}

export function hasDateOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  return startA < endB && endA > startB;
}

export function computeNightlyTariffNpr(params: {
  roomType: RoomType;
  mealPlan: MealPlan;
  adults: number;
  children: number;
  extraBeds: number;
}): { roomRate: number; mealRate: number; extraBedAmt: number; totalNightly: number } {
  const { roomType, mealPlan, adults, children, extraBeds } = params;
  const paxCount = Math.max(1, adults + Math.round(children * 0.5));
  const perPaxAddon =
    mealPlan === 'CP'
      ? roomType.cpAddon
      : mealPlan === 'MAP'
        ? roomType.mapAddon
        : mealPlan === 'AP'
          ? roomType.apAddon
          : 0;
  const roomRate = Math.max(0, Number(roomType.baseRateNpr) || 0);
  const mealRate = Math.max(0, Math.round(perPaxAddon * paxCount));
  const extraBedAmt = Math.max(0, extraBeds * (Number(roomType.extraBedRate) || 0));
  return {
    roomRate,
    mealRate,
    extraBedAmt,
    totalNightly: roomRate + mealRate + extraBedAmt,
  };
}

export function computeMealPlanForecast(reservations: HotelReservation[]): {
  breakfastPax: number;
  lunchPax: number;
  dinnerPax: number;
  byPlan: Record<MealPlan, number>;
} {
  let breakfastPax = 0;
  let lunchPax = 0;
  let dinnerPax = 0;
  const byPlan: Record<MealPlan, number> = { EP: 0, CP: 0, MAP: 0, AP: 0 };

  for (const res of reservations) {
    if (res.status !== 'checked_in') continue;
    const pax = Math.max(1, (res.adults || 1) + (res.children || 0));
    byPlan[res.mealPlan] = (byPlan[res.mealPlan] || 0) + pax;
    const info = MEAL_PLAN_INFO[res.mealPlan];
    if (info.meals.b) breakfastPax += pax;
    if (info.meals.l) lunchPax += pax;
    if (info.meals.d) dinnerPax += pax;
  }

  return { breakfastPax, lunchPax, dinnerPax, byPlan };
}

export function computeHotelKpis(params: {
  rooms: HotelRoom[];
  reservations: HotelReservation[];
  folioItems: FolioItem[];
  businessDate: string;
}) {
  const { rooms, reservations, folioItems, businessDate } = params;
  const sellableRooms = rooms.filter((r) => r.status !== 'ooo');
  const totalSellable = Math.max(1, sellableRooms.length);
  const occupiedCount = rooms.filter((r) => r.status === 'occupied').length;
  const inHouseRes = reservations.filter((r) => r.status === 'checked_in');
  const arrivalsToday = reservations.filter(
    (r) => r.status === 'confirmed' && r.checkInDate === businessDate
  ).length;
  const departuresToday = reservations.filter(
    (r) => r.status === 'checked_in' && r.checkOutDate === businessDate
  ).length;
  const inHouseGuests = inHouseRes.reduce(
    (s, r) => s + Math.max(1, r.adults || 1) + (r.children || 0),
    0
  );

  const occupancyPct = Math.min(100, Number(((occupiedCount / totalSellable) * 100).toFixed(1)));
  const activeNightlyRoomRev = inHouseRes.reduce((s, r) => s + (r.nightlyRateNpr || 0), 0);
  const adr = occupiedCount > 0 ? Math.round(activeNightlyRoomRev / occupiedCount) : 0;
  const revpar = Math.round(activeNightlyRoomRev / totalSellable);

  const activeFolioBalance = folioItems
    .filter((f) => !f.voided && inHouseRes.some((r) => r.id === f.reservationId))
    .reduce((s, f) => s + f.amountNpr, 0);

  return {
    totalRooms: rooms.length,
    sellableRooms: sellableRooms.length,
    occupiedCount,
    dirtyCount: rooms.filter((r) => r.status === 'dirty').length,
    cleanCount: rooms.filter((r) => r.status === 'clean' || r.status === 'inspected').length,
    oooCount: rooms.filter((r) => r.status === 'ooo').length,
    arrivalsToday,
    departuresToday,
    inHouseGuests,
    occupancyPct,
    adr,
    revpar,
    activeFolioBalance,
    mealForecast: computeMealPlanForecast(reservations),
  };
}

export function exportPoliceRegisterCsv(records: GuestKycRecord[], filename: string) {
  const headers = [
    'Room',
    'Full Name',
    'Phone',
    'Nationality',
    'Category',
    'ID Type',
    'ID / Passport No',
    'Visa No',
    'Visa Expiry',
    'Entry Port',
    'Coming From',
    'Going To',
    'Purpose',
    'Vehicle No',
    'Check-In AD',
    'Check-In BS',
    'Check-Out AD',
  ];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = records.map((r) => [
    r.roomNumber,
    r.fullName,
    r.phone,
    r.nationality,
    r.isForeign ? 'Foreign/SAARC' : 'Domestic',
    r.idType,
    r.idNumber,
    r.visaNumber || '',
    r.visaExpiry || '',
    r.entryPort || '',
    r.comingFrom || '',
    r.goingTo || '',
    r.purpose,
    r.vehicleNo || '',
    r.checkInDate,
    r.checkInBs || '',
    r.checkOutDate,
  ]);
  const csv = [headers.map(esc).join(','), ...rows.map((row) => row.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
