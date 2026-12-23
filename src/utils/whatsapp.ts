import type { BanquetBooking, CustomerRecord, HotelReservation, OrderRecord, RestaurantSettings } from '../types';
import { adToBs } from './nepal';

function normalizeNepalPhone(raw?: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('977')) return digits;
  if (digits.length === 10 && digits.startsWith('9')) return `977${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone: string | undefined, message: string): string {
  const cleanPhone = normalizeNepalPhone(phone);
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildWhatsAppBillUrl(
  order: OrderRecord,
  settings: RestaurantSettings,
  formatMoney: (n: number) => string
): string {
  const invNo = order.fiscalInvoiceNo || `${settings.invoicePrefix || 'INV-'}${order.orderNumber}`;
  const bs = order.bsDate || adToBs(order.createdAt).iso;
  const itemsText = order.items.map((i) => `• ${i.qty}× ${i.name} (${formatMoney(i.price * i.qty)})`).join('\n');
  const lines = [
    `*${settings.restaurantName}*`,
    settings.taxId ? `PAN/VAT: ${settings.taxId}` : '',
    `Invoice: ${invNo} | BS: ${bs}`,
    '',
    itemsText,
    '',
    `*Total: ${formatMoney(order.total)}* (${order.paymentStatus.toUpperCase()})`,
    order.paymentMethod !== 'unpaid' ? `Method: ${order.paymentMethod.toUpperCase()}` : '',
    settings.fonepayLabel ? `Fonepay: ${settings.fonepayLabel}` : '',
    '',
    'धन्यवाद! Thank you for dining with us.',
  ].filter(Boolean);
  return buildWhatsAppUrl(order.customerPhone, lines.join('\n'));
}

export function buildWhatsAppReadyUrl(order: OrderRecord, settings: RestaurantSettings): string {
  const target = order.tableNumber ? `Table ${order.tableNumber}` : order.fulfillment.toUpperCase();
  const msg = `नमस्ते! Your order *#${order.orderNumber}* (${target}) at *${settings.restaurantName}* is READY! Please collect or ask our server.`;
  return buildWhatsAppUrl(order.customerPhone, msg);
}

export function buildWhatsAppKhataReminderUrl(
  customer: CustomerRecord,
  settings: RestaurantSettings,
  formatMoney: (n: number) => string
): string {
  const due = customer.khataBalance ?? 0;
  const lines = [
    `नमस्ते ${customer.name} ज्यू,`,
    `Gentle reminder from *${settings.restaurantName}*: your current Khata (credit) balance is *${formatMoney(due)}*.`,
    '',
    'Payment options:',
    settings.fonepayLabel ? `• Fonepay: ${settings.fonepayLabel}` : '',
    settings.esewaId ? `• eSewa ID: ${settings.esewaId}` : '',
    settings.khaltiId ? `• Khalti ID: ${settings.khaltiId}` : '',
    settings.bankAccountInfo ? `• Bank: ${settings.bankAccountInfo}` : '',
    '',
    'Please share the transaction reference after payment. धन्यवाद!',
  ].filter(Boolean);
  return buildWhatsAppUrl(customer.phone, lines.join('\n'));
}

export function buildWhatsAppBookingConfirmUrl(
  res: HotelReservation,
  roomTypeName: string,
  settings: RestaurantSettings,
  formatMoney: (n: number) => string
): string {
  const lines = [
    `नमस्ते ${res.guestName} ज्यू!`,
    `Your reservation at *${settings.restaurantName}* is *CONFIRMED* ✅`,
    '',
    `Ref: *${res.reservationNo}*`,
    `Room: #${res.roomNumber} (${roomTypeName})`,
    `Check-In: ${res.checkInDate} (${settings.checkInTime || '14:00'})`,
    `Check-Out: ${res.checkOutDate} (${settings.checkOutTime || '12:00'}) · ${res.nights}N`,
    `Plan: ${res.mealPlan} · Rate: ${formatMoney(res.nightlyRateNpr)}/night (VAT incl.)`,
    res.advancePaid > 0 ? `Advance Received: ${formatMoney(res.advancePaid)}` : '',
    settings.address ? `Location: ${settings.address}` : '',
    '',
    'Please carry a valid Citizenship/Passport for check-in. Looking forward to hosting you!',
  ].filter(Boolean);
  return buildWhatsAppUrl(res.guestPhone, lines.join('\n'));
}

export function buildWhatsAppCheckInWelcomeUrl(
  res: HotelReservation,
  settings: RestaurantSettings
): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const conciergeUrl = origin ? `${origin}/?mode=room&r=${encodeURIComponent(res.roomNumber)}` : '';
  const lines = [
    `स्वागतम ${res.guestName} ज्यू! Welcome to *${settings.restaurantName}*`,
    `You are checked into *Room #${res.roomNumber}*`,
    '',
    settings.wifiSsid
      ? `📶 Wi-Fi: *${settings.wifiSsid}*${settings.wifiPassword ? ` | Pass: *${settings.wifiPassword}*` : ' (Open)'}`
      : '',
    conciergeUrl ? `🍽️ Room Service & Housekeeping: ${conciergeUrl}` : '',
    `Check-Out Time: ${settings.checkOutTime || '12:00'} on ${res.checkOutDate}`,
    settings.phone ? `Front Desk: ${settings.phone}` : '',
    '',
    'Have a wonderful stay!',
  ].filter(Boolean);
  return buildWhatsAppUrl(res.guestPhone, lines.join('\n'));
}

export function buildWhatsAppHotelFolioUrl(
  res: HotelReservation,
  totals: { grossCharges: number; totalCredits: number; balanceDue: number },
  settings: RestaurantSettings,
  formatMoney: (n: number) => string
): string {
  const inv = res.invoiceNo || res.reservationNo;
  const bs = adToBs(new Date()).iso;
  const lines = [
    `*${settings.restaurantName}* — Stay Folio`,
    settings.taxId ? `PAN/VAT: ${settings.taxId}` : '',
    `Invoice/Ref: ${inv} | BS: ${bs}`,
    `Guest: ${res.guestName} (Room #${res.roomNumber})`,
    `Stay: ${res.checkInDate} → ${res.checkOutDate} (${res.nights}N · ${res.mealPlan})`,
    '',
    `Total Charges: ${formatMoney(totals.grossCharges)} (13% VAT incl.)`,
    `Paid / Advance: -${formatMoney(totals.totalCredits)}`,
    `*Net Balance Due: ${formatMoney(totals.balanceDue)}*`,
    '',
    'Zero mandatory service charge (voluntary tips only).',
    'धन्यवाद! Thank you for staying with us.',
  ].filter(Boolean);
  return buildWhatsAppUrl(res.guestPhone, lines.join('\n'));
}

export function buildWhatsAppGroupStatementUrl(params: {
  groupName: string;
  roomCount: number;
  agencyBalance: number;
  guestExtras: number;
  phone?: string;
  settings: RestaurantSettings;
  formatMoney: (n: number) => string;
}): string {
  const { groupName, roomCount, agencyBalance, guestExtras, phone, settings, formatMoney } = params;
  const lines = [
    `*${settings.restaurantName}* — Group Master Statement`,
    settings.taxId ? `PAN/VAT: ${settings.taxId}` : '',
    `Group / Agency: *${groupName}*`,
    `Rooms Included: ${roomCount}`,
    '',
    `*Master Agency Balance Due: ${formatMoney(agencyBalance)}* (13% VAT incl.)`,
    guestExtras > 0 ? `(Guest Personal Extras settled separately: ${formatMoney(guestExtras)})` : '',
    '',
    settings.fonepayLabel ? `Fonepay: ${settings.fonepayLabel}` : '',
    settings.bankAccountInfo ? `Bank: ${settings.bankAccountInfo}` : '',
    '',
    'धन्यवाद! Thank you for partnering with us.',
  ].filter(Boolean);
  return buildWhatsAppUrl(phone, lines.join('\n'));
}

export function buildWhatsAppBanquetQuoteUrl(
  booking: BanquetBooking,
  settings: RestaurantSettings,
  formatMoney: (n: number) => string
): string {
  const balance = Math.max(0, booking.totalAmount - booking.advancePaid);
  const lines = [
    `*${settings.restaurantName}* — Banquet & Event Quote`,
    settings.taxId ? `PAN/VAT: ${settings.taxId}` : '',
    `Ref: *${booking.bookingNo}*`,
    `Event: *${booking.eventTitle}*`,
    `Venue: ${booking.hallName} (${booking.slot.replace('_', ' ')})`,
    `Date: ${booking.eventDateAd} (BS ${booking.eventDateBs})`,
    '',
    `Catering: ${booking.pax} pax × ${formatMoney(booking.plateRate)} = ${formatMoney(booking.pax * booking.plateRate)}`,
    booking.hallHireFee > 0 ? `Hall Hire: ${formatMoney(booking.hallHireFee)}` : '',
    booking.avCharges > 0 ? `AV / Sound: ${formatMoney(booking.avCharges)}` : '',
    '',
    `*Total Contract: ${formatMoney(booking.totalAmount)}* (13% VAT incl.)`,
    booking.advancePaid > 0 ? `Advance Paid (Baina): -${formatMoney(booking.advancePaid)}` : '',
    `*Balance Due: ${formatMoney(balance)}*`,
    '',
    'Zero mandatory service charge. धन्यवाद!',
  ].filter(Boolean);
  return buildWhatsAppUrl(booking.clientPhone, lines.join('\n'));
}
