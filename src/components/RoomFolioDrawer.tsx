import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Ban,
  Banknote,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  MessageCircle,
  Plus,
  Printer,
  QrCode,
  Receipt,
  Wifi,
  X,
} from 'lucide-react';
import { useHotel } from '../context/HotelContext';
import { useRestaurant } from '../context/RestaurantContext';
import { GuestGrcModal } from './GuestGrcModal';
import {
  FOLIO_CATEGORY_LABELS,
  MEAL_PLAN_INFO,
} from '../utils/hotel';
import { adToBs, numberToWordsNpr } from '../utils/nepal';
import {
  buildWhatsAppCheckInWelcomeUrl,
  buildWhatsAppHotelFolioUrl,
} from '../utils/whatsapp';
import type {
  FolioBucket,
  FolioCategory,
  HotelReservation,
  PaymentMethod,
} from '../types';

interface RoomFolioDrawerProps {
  reservation: HotelReservation;
  onClose: () => void;
}

const CHARGE_CATEGORIES: FolioCategory[] = [
  'minibar',
  'laundry',
  'room_service',
  'pos_fb',
  'spa',
  'transport',
  'extra_bed',
  'misc',
  'advance_deposit',
  'payment',
  'discount',
];

export function RoomFolioDrawer({ reservation, onClose }: RoomFolioDrawerProps) {
  const { settings, formatMoney, notify } = useRestaurant();
  const {
    folioItems,
    fxRates,
    roomTypes,
    postFolioItem,
    switchFolioBucket,
    voidFolioItem,
    checkOutGuest,
  } = useHotel();

  const [activeBucket, setActiveBucket] = useState<'all' | FolioBucket>('all');
  const [cat, setCat] = useState<FolioCategory>('laundry');
  const [desc, setDesc] = useState('');
  const [qty, setQty] = useState(1);
  const [unitPrice, setUnitPrice] = useState('');
  const [bucket, setBucket] = useState<FolioBucket>(
    reservation.groupName ? 'master_agency' : 'guest_extras'
  );
  const [posting, setPosting] = useState(false);

  // Checkout settlement modal state
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('fonepay');
  const [payCurrency, setPayCurrency] = useState<'NPR' | 'USD' | 'EUR' | 'INR' | 'GBP'>(
    reservation.currency || 'NPR'
  );
  const [guestPan, setGuestPan] = useState(reservation.guestPan || '');
  const [issuedInvoiceNo, setIssuedInvoiceNo] = useState<string | null>(reservation.invoiceNo || null);
  const [grcOpen, setGrcOpen] = useState(false);

  const roomType = roomTypes.find((rt) => rt.id === reservation.roomTypeId);

  const items = useMemo(
    () => folioItems.filter((f) => f.reservationId === reservation.id),
    [folioItems, reservation.id]
  );

  const visibleItems = useMemo(
    () =>
      items.filter(
        (f) => activeBucket === 'all' || f.folioBucket === activeBucket
      ),
    [items, activeBucket]
  );

  const totals = useMemo(() => {
    const valid = items.filter((f) => !f.voided);
    const grossCharges = valid.filter((f) => f.amountNpr > 0).reduce((s, f) => s + f.amountNpr, 0);
    const totalCredits = valid.filter((f) => f.amountNpr < 0).reduce((s, f) => s + Math.abs(f.amountNpr), 0);
    const balanceDue = Number((grossCharges - totalCredits).toFixed(2));
    const guestBalance = valid
      .filter((f) => f.folioBucket === 'guest_extras')
      .reduce((s, f) => s + f.amountNpr, 0);
    const agencyBalance = valid
      .filter((f) => f.folioBucket === 'master_agency')
      .reduce((s, f) => s + f.amountNpr, 0);
    const taxableBase = Number((grossCharges / (1 + (settings.taxRate || 0.13))).toFixed(2));
    const vatIncluded = Number((grossCharges - taxableBase).toFixed(2));
    return { grossCharges, totalCredits, balanceDue, guestBalance, agencyBalance, taxableBase, vatIncluded };
  }, [items, settings.taxRate]);

  const activeFxRate =
    payCurrency === 'NPR'
      ? 1
      : fxRates.find((r) => r.code === payCurrency)?.rateToNpr || 1;
  const fxEquivalent = activeFxRate > 0 ? totals.balanceDue / activeFxRate : totals.balanceDue;

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(unitPrice);
    if (!desc.trim() || !Number.isFinite(price) || price <= 0) {
      notify('Enter a valid description and positive amount.', 'amber');
      return;
    }
    setPosting(true);
    try {
      const isCredit = cat === 'advance_deposit' || cat === 'payment' || cat === 'discount';
      await postFolioItem({
        reservationId: reservation.id,
        roomNumber: reservation.roomNumber,
        folioBucket: bucket,
        category: cat,
        description: desc.trim(),
        qty: Math.max(1, qty),
        unitPrice: price,
        isCredit,
        paymentMethod: isCredit ? 'fonepay' : undefined,
      });
      setDesc('');
      setUnitPrice('');
      setQty(1);
    } finally {
      setPosting(false);
    }
  };

  const handleCheckout = async () => {
    const inv = await checkOutGuest({
      reservation,
      method: payMethod,
      settlementAmount: Math.max(0, totals.balanceDue),
      currency: payCurrency,
      fxRate: activeFxRate,
      guestPan: guestPan.trim() || undefined,
    });
    setIssuedInvoiceNo(inv);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="flex-1 bg-[#121A16]/40" onClick={onClose} />
      <div className="w-full max-w-2xl bg-white h-full border-l border-[#DCE3DF] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DCE3DF] flex items-center justify-between gap-3 bg-[#F6F8F7]">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#047857] text-white">
                RM {reservation.roomNumber}
              </span>
              <h3 className="font-display text-lg font-bold text-[#121A16]">{reservation.guestName}</h3>
            </div>
            <p className="text-xs text-[#4B5B54] mt-0.5 font-mono">
              {reservation.reservationNo} · {roomType?.name || 'Room'} · {MEAL_PLAN_INFO[reservation.mealPlan].short} ·{' '}
              {reservation.checkInDate} → {reservation.checkOutDate} ({reservation.nights}N)
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#EFF4F1] cursor-pointer">
            <X className="w-5 h-5 text-[#4B5B54]" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 print-area">
          {/* Summary KPI strip */}
          <div className="grid grid-cols-3 gap-3 text-center">
            <div className="p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]">
              <p className="text-[11px] text-[#6D7D76]">Gross Charges</p>
              <p className="font-mono text-sm font-bold text-[#121A16] tabular-nums">
                {formatMoney(totals.grossCharges)}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]">
              <p className="text-[11px] text-[#047857]">Deposits / Paid</p>
              <p className="font-mono text-sm font-bold text-[#047857] tabular-nums">
                {formatMoney(totals.totalCredits)}
              </p>
            </div>
            <div className="p-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB]">
              <p className="text-[11px] text-[#B45309]">Balance Due</p>
              <p className="font-mono text-sm font-bold text-[#B45309] tabular-nums">
                {formatMoney(totals.balanceDue)}
              </p>
            </div>
          </div>

          {/* Split Folio Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="flex gap-1.5">
              {(
                [
                  ['all', `All (${items.length})`],
                  ['guest_extras', `Guest Extras (${formatMoney(totals.guestBalance)})`],
                  ['master_agency', `Master Agency (${formatMoney(totals.agencyBalance)})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setActiveBucket(key)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                    activeBucket === key
                      ? 'bg-[#047857] text-white border-[#047857]'
                      : 'bg-white text-[#4B5B54] border-[#DCE3DF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Quick Post Form */}
          {reservation.status !== 'checked_out' && (
            <form
              onSubmit={(e) => void handleAddItem(e)}
              className="p-4 rounded-xl border border-[#DCE3DF] bg-[#F6F8F7] space-y-3 print:hidden"
            >
              <p className="text-xs font-bold text-[#121A16]">Post Charge / Deposit / Payment</p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                <select
                  value={cat}
                  onChange={(e) => setCat(e.target.value as FolioCategory)}
                  className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs"
                >
                  {CHARGE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {FOLIO_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
                <select
                  value={bucket}
                  onChange={(e) => setBucket(e.target.value as FolioBucket)}
                  className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs"
                >
                  <option value="guest_extras">Guest Extras Folio</option>
                  <option value="master_agency">Master Agency / Group Folio</option>
                </select>
              </div>
              <div className="grid sm:grid-cols-12 gap-2">
                <input
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  placeholder="Description (e.g. Laundry 3 shirts, Airport cab...)"
                  className="sm:col-span-6 h-9 px-3 rounded-lg border border-[#DCE3DF] bg-white text-xs"
                />
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="sm:col-span-2 h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-mono text-center"
                />
                <input
                  type="number"
                  min={1}
                  step="1"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  placeholder="NPR"
                  className="sm:col-span-2 h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-mono"
                />
                <button
                  type="submit"
                  disabled={posting}
                  className="sm:col-span-2 h-9 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#065F46] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Post
                </button>
              </div>
            </form>
          )}

          {/* Printable Header for Tax Invoice */}
          <div className="hidden print:block text-center border-b border-dashed border-[#121A16] pb-3 mb-2">
            <h2 className="font-display font-bold text-lg">{settings.restaurantName}</h2>
            <p className="text-xs">{settings.address} · PAN/VAT: {settings.taxId}</p>
            <p className="text-xs font-bold mt-1">
              {settings.taxRegMode === 'pan' ? 'PAN BILL · प्यान बिल' : 'HOTEL TAX INVOICE · कर बीजक'}
            </p>
            <p className="text-xs font-mono">
              Invoice: {issuedInvoiceNo || 'PROFORMA'} · Room {reservation.roomNumber} · BS {adToBs(new Date()).iso}
            </p>
          </div>

          {/* Folio Ledger Table */}
          <div className="border border-[#DCE3DF] rounded-xl overflow-hidden">
            <table className="w-full text-xs">
              <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                <tr>
                  <th className="text-left px-3 py-2 font-medium">Date / Item</th>
                  <th className="text-left px-2 py-2 font-medium">Bucket</th>
                  <th className="text-right px-3 py-2 font-medium">Amount</th>
                  <th className="text-right px-2 py-2 font-medium print:hidden">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {visibleItems.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-4 py-8 text-center text-[#6D7D76]">
                      No folio charges recorded yet.
                    </td>
                  </tr>
                ) : (
                  visibleItems.map((item) => (
                    <tr key={item.id} className={item.voided ? 'opacity-45 line-through bg-[#FEF2F2]/40' : ''}>
                      <td className="px-3 py-2.5">
                        <p className="font-medium text-[#121A16]">{item.description}</p>
                        <p className="text-[10px] font-mono text-[#6D7D76]">
                          BS {item.bsDate} · {FOLIO_CATEGORY_LABELS[item.category]} · {item.qty}×
                        </p>
                      </td>
                      <td className="px-2 py-2.5">
                        <span
                          className={`text-[10px] font-medium px-1.5 py-0.5 rounded border ${
                            item.folioBucket === 'master_agency'
                              ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
                              : 'bg-[#F6F8F7] text-[#4B5B54] border-[#DCE3DF]'
                          }`}
                        >
                          {item.folioBucket === 'master_agency' ? 'Agency' : 'Guest'}
                        </span>
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-mono tabular-nums font-semibold ${
                          item.amountNpr < 0 ? 'text-[#047857]' : 'text-[#121A16]'
                        }`}
                      >
                        {item.amountNpr < 0 ? `-${formatMoney(Math.abs(item.amountNpr))}` : formatMoney(item.amountNpr)}
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap print:hidden">
                        {!item.voided && reservation.status !== 'checked_out' && (
                          <div className="inline-flex gap-1">
                            <button
                              title="Switch Guest / Agency bucket"
                              onClick={() =>
                                void switchFolioBucket(
                                  item,
                                  item.folioBucket === 'master_agency' ? 'guest_extras' : 'master_agency'
                                )
                              }
                              className="p-1 rounded border border-[#DCE3DF] hover:bg-[#EFF4F1] cursor-pointer"
                            >
                              <ArrowLeftRight className="w-3 h-3 text-[#4B5B54]" />
                            </button>
                            <button
                              title="Void entry"
                              onClick={() => void voidFolioItem(item, 'Front desk adjustment')}
                              className="p-1 rounded border border-[#FECACA] hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              <Ban className="w-3 h-3 text-[#B91C1C]" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* VAT-Inclusive Breakdown (2023 Nepal Compliance) */}
          <div className="p-3.5 rounded-xl bg-[#F6F8F7] border border-[#DCE3DF] text-xs space-y-1">
            {settings.taxRegMode !== 'pan' && (
              <>
                <div className="flex justify-between text-[#6D7D76]">
                  <span>Taxable Amount (VAT Inclusive ÷ 1.13)</span>
                  <span className="font-mono tabular-nums">{formatMoney(totals.taxableBase)}</span>
                </div>
                <div className="flex justify-between text-[#6D7D76]">
                  <span>Included 13% VAT</span>
                  <span className="font-mono tabular-nums">{formatMoney(totals.vatIncluded)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between text-[#6D7D76]">
              <span>Service Charge (Supreme Court 2023)</span>
              <span className="font-mono">रू 0 (Voluntary Tips Only)</span>
            </div>
            <div className="flex justify-between font-bold text-[#121A16] pt-1 border-t border-[#DCE3DF]">
              <span>Net Folio Balance</span>
              <span className="font-mono tabular-nums">{formatMoney(totals.balanceDue)}</span>
            </div>
            <p className="text-[10px] italic text-[#4B5B54] pt-0.5">
              In Words: {numberToWordsNpr(Math.max(0, totals.balanceDue))}
            </p>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-[#DCE3DF] bg-[#F6F8F7] flex flex-wrap gap-2 print:hidden">
          <button
            onClick={() => window.print()}
            className="h-10 px-3.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#EFF4F1] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            Print Folio
          </button>
          <button
            onClick={() => setGrcOpen(true)}
            className="h-10 px-3.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold inline-flex items-center gap-1.5 hover:border-[#047857] hover:text-[#047857] cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            Print GRC
          </button>
          {reservation.status === 'checked_in' && (
            <a
              href={buildWhatsAppCheckInWelcomeUrl(reservation, settings)}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-3.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#047857] hover:text-white transition-colors"
            >
              <Wifi className="w-3.5 h-3.5" />
              Wi-Fi Welcome
            </a>
          )}
          <a
            href={buildWhatsAppHotelFolioUrl(reservation, totals, settings, formatMoney)}
            target="_blank"
            rel="noopener noreferrer"
            className="h-10 px-3.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[#047857] hover:text-white transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            WhatsApp Folio
          </a>
          {reservation.status === 'checked_in' && (
            <button
              onClick={() => setCheckoutOpen(true)}
              className="flex-1 min-w-[160px] h-10 px-4 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#065F46] cursor-pointer"
            >
              <Receipt className="w-4 h-4" />
              Settle &amp; Check Out
            </button>
          )}
          {issuedInvoiceNo && (
            <span className="inline-flex items-center gap-1 px-3 h-10 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-mono text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" />
              {issuedInvoiceNo}
            </span>
          )}
        </div>
      </div>

      {/* Checkout Settlement Modal */}
      {checkoutOpen && (
        <div className="fixed inset-0 z-[60] bg-[#121A16]/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="font-display font-bold text-[#121A16]">
                Checkout Settlement · Room {reservation.roomNumber}
              </h4>
              <button onClick={() => setCheckoutOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {issuedInvoiceNo ? (
              <div className="text-center py-4 space-y-3">
                <CheckCircle2 className="w-12 h-12 mx-auto text-[#047857]" />
                <p className="font-display font-bold text-lg text-[#121A16]">Checked Out Successfully</p>
                <p className="font-mono text-sm text-[#047857] font-bold">Invoice: {issuedInvoiceNo}</p>
                <p className="text-xs text-[#4B5B54]">
                  Room {reservation.roomNumber} has been marked Dirty and Housekeeping has been alerted.
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      setCheckoutOpen(false);
                      window.print();
                    }}
                    className="h-10 rounded-lg bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                  >
                    Print Tax Invoice
                  </button>
                  <a
                    href={buildWhatsAppHotelFolioUrl(
                      { ...reservation, invoiceNo: issuedInvoiceNo },
                      totals,
                      settings,
                      formatMoney
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="h-10 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#047857] hover:text-white transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp Folio
                  </a>
                </div>
              </div>
            ) : (
              <>
                <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] flex justify-between items-center text-xs">
                  <span className="font-medium text-[#B45309]">Net Amount Due (NPR)</span>
                  <span className="font-mono text-base font-bold text-[#B45309] tabular-nums">
                    {formatMoney(Math.max(0, totals.balanceDue))}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[#4B5B54] font-medium mb-1">Settle Currency</label>
                    <select
                      value={payCurrency}
                      onChange={(e) => setPayCurrency(e.target.value as typeof payCurrency)}
                      className="w-full h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white font-mono"
                    >
                      <option value="NPR">NPR (रू)</option>
                      {fxRates.map((fx) => (
                        <option key={fx.code} value={fx.code}>
                          {fx.code} (1 = रू {fx.rateToNpr})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[#4B5B54] font-medium mb-1">Buyer 9-digit PAN</label>
                    <input
                      value={guestPan}
                      onChange={(e) => setGuestPan(e.target.value.replace(/\D/g, '').slice(0, 9))}
                      placeholder="Optional"
                      className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                    />
                  </div>
                </div>

                {payCurrency !== 'NPR' && (
                  <p className="text-xs font-mono text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 rounded-lg">
                    Tourist Quote: {payCurrency} {fxEquivalent.toFixed(2)} (Rate: {activeFxRate} NPR)
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {(
                    [
                      ['fonepay', 'Fonepay QR', QrCode],
                      ['cash', 'Cash', Banknote],
                      ['card', 'Card', CreditCard],
                      ['khata', 'City Ledger (Credit)', Building2],
                    ] as const
                  ).map(([m, label, Icon]) => (
                    <button
                      key={m}
                      onClick={() => setPayMethod(m)}
                      className={`h-10 px-3 rounded-lg border inline-flex items-center justify-center gap-1.5 font-semibold cursor-pointer ${
                        payMethod === m
                          ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                          : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  onClick={() => void handleCheckout()}
                  className="w-full h-11 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer"
                >
                  Confirm Settlement &amp; Issue Invoice
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {grcOpen && (
        <GuestGrcModal reservation={reservation} onClose={() => setGrcOpen(false)} />
      )}
    </div>
  );
}
