import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  BedDouble,
  BookOpenCheck,
  CreditCard,
  LayoutGrid,
  List,
  Maximize2,
  MessageCircle,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  QrCode,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Split,
  Trash2,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useRestaurant } from '../context/RestaurantContext';
import { useHotel } from '../context/HotelContext';
import { CustomizeItemModal } from './CustomizeItemModal';
import { ManagerPinModal } from './ManagerPinModal';
import { LoyaltyLookupWidget, type LoyaltySelection } from './LoyaltyLookupWidget';
import { PosBillSplitterModal } from './PosBillSplitterModal';
import { StaffPinSwitcher } from './StaffPinSwitcher';
import { broadcastCustomerScreen } from '../utils/displayCloudSync';
import { buildWhatsAppBillUrl } from '../utils/whatsapp';
import { computeLoyaltyDiscountAmount } from '../utils/loyalty';
import { t, type UiLang } from '../utils/i18n';
import {
  adToBs,
  buildFiscalInvoiceNo,
  computeNepalTotals,
  getBsFiscalYear,
  isValidPanNumber,
  NEPAL_FISCAL_LIMITS,
  numberToWordsNpr,
} from '../utils/nepal';
import {
  MENU_CATEGORIES,
  type CartItem,
  type DeliveryChannel,
  type FulfillmentType,
  type HeldPosTab,
  type InvoiceType,
  type MenuItem,
  type OrderRecord,
  type PaymentMethod,
  type SelectedModifier,
} from '../types';

const HELD_TABS_KEY = 'greenleaf_pos_held_tabs_v1';

export function PosView() {
  const {
    menu,
    tables,
    orders,
    customers,
    settings,
    formatMoney,
    placeOrder,
    settleOrderPayment,
    recordInvoiceReprint,
    saveMenuItem,
    logAuditEvent,
    notify,
  } = useRestaurant();
  const { activeCheckedInReservations, postFolioItem } = useHotel();

  const uiLang: UiLang = settings.uiLang === 'ne' ? 'ne' : 'en';

  const [category, setCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [largeCards, setLargeCards] = useState(true);
  const [fulfillment, setFulfillment] = useState<FulfillmentType>('dine_in');
  const [deliveryChannel, setDeliveryChannel] = useState<DeliveryChannel>('direct');
  const [tableNumber, setTableNumber] = useState<number>(tables[0]?.number || 1);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPan, setCustomerPan] = useState('');
  const [invoiceType, setInvoiceType] = useState<InvoiceType>(
    settings.taxRegMode === 'pan'
      ? 'pan_bill'
      : settings.allowAbbreviatedInvoice
        ? 'abbreviated_tax_invoice'
        : 'tax_invoice'
  );
  const [discountPct, setDiscountPct] = useState(0);
  const [discountApproved, setDiscountApproved] = useState(false);
  const [pendingPinDiscount, setPendingPinDiscount] = useState<number | null>(null);
  const [redeemPoints, setRedeemPoints] = useState(0);
  const [tipAmt, setTipAmt] = useState(0);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customizing, setCustomizing] = useState<MenuItem | null>(null);
  const [sending, setSending] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState<OrderRecord | null>(null);
  const [printMode, setPrintMode] = useState<'invoice' | 'kot' | 'bot'>('invoice');

  // Split payment modal
  const [splitTarget, setSplitTarget] = useState<{ mode: 'new' | 'existing'; order?: OrderRecord; total: number } | null>(null);
  const [splitCash, setSplitCash] = useState('');
  const [splitCard, setSplitCard] = useState('');

  // Digital QR / Wallet modal
  const [walletTarget, setWalletTarget] = useState<{
    method: 'fonepay' | 'esewa' | 'khalti' | 'bank';
    mode: 'new' | 'existing';
    order?: OrderRecord;
    total: number;
  } | null>(null);
  const [walletRef, setWalletRef] = useState('');
  const [qrUrl, setQrUrl] = useState('');
  const [feedbackQrUrl, setFeedbackQrUrl] = useState('');
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [loyaltyPhone, setLoyaltyPhone] = useState('');
  const [loyaltySel, setLoyaltySel] = useState<LoyaltySelection>({
    card: null,
    redeemPoints: 0,
    rewardTierId: null,
    discountAmount: 0,
  });

  // Held / Parked Tabs for waiter & cashier speed
  const [heldTabs, setHeldTabs] = useState<HeldPosTab[]>(() => {
    try {
      const raw = localStorage.getItem(HELD_TABS_KEY);
      return raw ? (JSON.parse(raw) as HeldPosTab[]) : [];
    } catch {
      return [];
    }
  });
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);
  const [billSplitterOpen, setBillSplitterOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(HELD_TABS_KEY, JSON.stringify(heldTabs));
    } catch {
      // Ignore storage quota errors
    }
  }, [heldTabs]);

  const handleHoldCurrentTab = () => {
    if (cart.length === 0) return;
    const label =
      fulfillment === 'dine_in'
        ? `Table #${tableNumber}${customerName ? ` · ${customerName}` : ''}`
        : `${fulfillment === 'delivery' ? 'Delivery' : 'Takeaway'}${customerName ? ` · ${customerName}` : ''}`;
    const tab: HeldPosTab = {
      id: `hold_${Date.now().toString(36)}`,
      label,
      fulfillment,
      tableNumber,
      customerName,
      customerPan,
      discountPct,
      cart,
      savedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setHeldTabs((prev) => [tab, ...prev]);
    setCart([]);
    setCustomerName('');
    setCustomerPan('');
    setDiscountPct(0);
    notify(`Held tab: ${label}`);
  };

  const handleResumeHeldTab = (tab: HeldPosTab) => {
    setFulfillment(tab.fulfillment);
    setTableNumber(tab.tableNumber);
    setCustomerName(tab.customerName);
    setCustomerPan(tab.customerPan);
    setDiscountPct(tab.discountPct);
    setCart(tab.cart);
    setHeldTabs((prev) => prev.filter((t) => t.id !== tab.id));
    setHeldDrawerOpen(false);
    notify(`Resumed tab: ${tab.label}`);
  };

  useEffect(() => {
    if (!receiptOrder) {
      setFeedbackQrUrl('');
      return;
    }
    const baseOrigin = typeof window !== 'undefined' ? window.location.origin : '';
    const targetUrl =
      (settings.feedbackUrl || '').trim() ||
      `${baseOrigin}/?mode=feedback&order=${receiptOrder.orderNumber}`;
    QRCode.toDataURL(targetUrl, { width: 140, margin: 1 })
      .then((url) => setFeedbackQrUrl(url))
      .catch(() => setFeedbackQrUrl(''));
  }, [receiptOrder, settings.feedbackUrl]);

  useEffect(() => {
    if (!walletTarget) {
      setQrUrl('');
      return;
    }
    const payload =
      walletTarget.method === 'fonepay'
        ? settings.fonepayQrData || `FONEPAY:${settings.restaurantName}:${settings.taxId || ''}`
        : walletTarget.method === 'esewa'
          ? `ESEWA:${settings.esewaId || ''}:AMT:${walletTarget.total.toFixed(2)}`
          : walletTarget.method === 'khalti'
            ? `KHALTI:${settings.khaltiId || ''}:AMT:${walletTarget.total.toFixed(2)}`
            : settings.bankAccountInfo || settings.restaurantName;

    QRCode.toDataURL(payload, { width: 200, margin: 1 })
      .then((url) => setQrUrl(url))
      .catch(() => setQrUrl(''));
  }, [walletTarget, settings]);

  const availableMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((m) => {
      if (!m.available) return false;
      if (category === 'Combos' && !m.isCombo) return false;
      if (category !== 'All' && category !== 'Combos' && m.category !== category) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        (m.nameNp || '').toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.comboItems || '').toLowerCase().includes(q)
      );
    });
  }, [menu, category, searchQuery]);

  const unpaidOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'unpaid' && o.status !== 'cancelled'),
    [orders]
  );

  const subtotal = cart.reduce(
    (s, c) => s + (c.item.price + c.modifiers.reduce((ms, m) => ms + m.priceDelta, 0)) * c.qty,
    0
  );
  const effectiveRedeemPts = loyaltySel.redeemPoints > 0 ? loyaltySel.redeemPoints : redeemPoints;
  const loyaltyDiscountAmt = computeLoyaltyDiscountAmount({
    redeemPoints: effectiveRedeemPts,
    pointValue: settings.loyaltyPointValue ?? 1,
    rewardTierId: loyaltySel.rewardTierId,
    maxAmount: subtotal,
  });
  const discountAmt = Math.min(
    subtotal,
    Number(((subtotal * discountPct) / 100 + loyaltyDiscountAmt).toFixed(2))
  );
  const totals = computeNepalTotals({
    subtotal,
    discount: discountAmt,
    tip: tipAmt,
    taxRate: settings.taxRate,
    taxRegMode: settings.taxRegMode,
    taxInclusive: settings.taxInclusive,
    serviceChargeEnabled: settings.serviceChargeEnabled,
    serviceChargeRate: settings.serviceChargeRate,
  });

  const exceedsAbbreviatedLimit =
    settings.taxRegMode !== 'pan' &&
    invoiceType === 'abbreviated_tax_invoice' &&
    totals.total > NEPAL_FISCAL_LIMITS.ABBREVIATED_TAX_INVOICE_LIMIT;

  // Broadcast live cart, VAT, discount, total, and dynamic Fonepay QR to Customer-Facing Second Screen
  useEffect(() => {
    const mode: 'idle' | 'cart' | 'payment' | 'thankyou' = walletTarget
      ? 'payment'
      : receiptOrder && cart.length === 0
        ? 'thankyou'
        : cart.length > 0
          ? 'cart'
          : 'idle';

    broadcastCustomerScreen({
      restaurantName: settings.restaurantName,
      currencySymbol: settings.currencySymbol,
      mode,
      fulfillment,
      tableNumber: fulfillment === 'dine_in' ? tableNumber : undefined,
      lines: cart.map((c) => {
        const modSum = c.modifiers.reduce((s, m) => s + m.priceDelta, 0);
        const unitPrice = Number((c.item.price + modSum).toFixed(2));
        return {
          cartKey: c.cartKey,
          name: c.item.name,
          nameNp: c.item.nameNp,
          qty: c.qty,
          unitPrice,
          lineTotal: Number((unitPrice * c.qty).toFixed(2)),
          modifiersLabel: c.modifiers.length > 0 ? c.modifiers.map((m) => m.name).join(', ') : undefined,
        };
      }),
      subtotal,
      discount: discountAmt,
      serviceCharge: totals.serviceCharge,
      tax: totals.vatAmount,
      tip: tipAmt,
      total: walletTarget ? walletTarget.total : totals.total,
      paymentMethod: walletTarget?.method,
      qrPayload: settings.fonepayQrData || `FONEPAY:${settings.restaurantName}:${settings.taxId || ''}`,
      esewaId: settings.esewaId,
      khaltiId: settings.khaltiId,
      bankAccountInfo: settings.bankAccountInfo,
      fonepayLabel: settings.fonepayLabel,
      lastOrderNumber: receiptOrder?.orderNumber,
      updatedAtMs: Date.now(),
    });
  }, [
    cart,
    walletTarget,
    receiptOrder,
    fulfillment,
    tableNumber,
    subtotal,
    discountAmt,
    totals.serviceCharge,
    totals.vatAmount,
    totals.total,
    tipAmt,
    settings,
  ]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const handleSelectCustomer = (id: string) => {
    setSelectedCustomerId(id);
    const cus = customers.find((c) => c.id === id);
    if (cus) {
      setCustomerName(cus.name);
      if (cus.panNumber) setCustomerPan(cus.panNumber);
    }
  };

  const addConfigured = (payload: {
    item: MenuItem;
    qty: number;
    modifiers: SelectedModifier[];
    note: string;
  }) => {
    const modKey = payload.modifiers.map((m) => m.code).sort().join('|');
    const cartKey = `${payload.item.id}::${modKey}::${payload.note}`;
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.cartKey === cartKey);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: next[idx].qty + payload.qty };
        return next;
      }
      return [...prev, { cartKey, ...payload }];
    });
  };

  const updateQty = (cartKey: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const handleSubmit = async (
    markPaid: boolean,
    method: PaymentMethod,
    opts?: {
      cashPaid?: number;
      cardPaid?: number;
      digitalPaid?: number;
      walletRef?: string;
    }
  ) => {
    if (cart.length === 0) return;
    if (customerPan.trim() && !isValidPanNumber(customerPan.trim())) {
      notify('Buyer PAN must be exactly 9 digits.', 'amber');
      return;
    }
    if (method === 'khata') {
      if (!selectedCustomer) {
        notify('Select a CRM customer to charge to Khata (credit ledger).', 'amber');
        return;
      }
      const projected = (selectedCustomer.khataBalance ?? 0) + totals.total;
      const limit = selectedCustomer.creditLimit ?? 15000;
      if (projected > limit) {
        notify(
          `Warning: ${selectedCustomer.name}'s Khata balance (${formatMoney(projected)}) exceeds limit (${formatMoney(limit)}).`,
          'amber'
        );
      }
    }

    const effectiveInvoiceType: InvoiceType =
      settings.taxRegMode === 'pan'
        ? 'pan_bill'
        : exceedsAbbreviatedLimit
          ? 'tax_invoice'
          : invoiceType;

    setSending(true);
    try {
      const builtItems = cart.map((c) => ({
        sku: c.item.sku,
        name: c.item.name,
        station: c.item.station,
        price: Number((c.item.price + c.modifiers.reduce((s, m) => s + m.priceDelta, 0)).toFixed(2)),
        qty: c.qty,
        note: c.note || undefined,
        modifiers: c.modifiers.length > 0 ? c.modifiers : undefined,
      }));
      const res = await placeOrder({
        source: 'pos',
        fulfillment,
        deliveryChannel: fulfillment === 'dine_in' ? 'direct' : deliveryChannel,
        tableNumber: fulfillment === 'dine_in' ? tableNumber : undefined,
        customerId: selectedCustomer?.id,
        customerName:
          customerName.trim() ||
          (fulfillment === 'dine_in' ? `Table ${tableNumber}` : 'Walk-in Guest'),
        customerPhone: loyaltyPhone.trim() || selectedCustomer?.phone || undefined,
        customerPan: customerPan.trim() || undefined,
        discount: discountAmt,
        loyaltyPointsRedeemed: effectiveRedeemPts > 0 ? effectiveRedeemPts : undefined,
        loyaltyRewardTierId: loyaltySel.rewardTierId || undefined,
        loyaltyDiscount: loyaltyDiscountAmt > 0 ? loyaltyDiscountAmt : undefined,
        loyaltyTier: loyaltySel.card?.tierId,
        tip: tipAmt,
        invoiceType: effectiveInvoiceType,
        paymentMethod: method,
        markPaid,
        cashPaid: opts?.cashPaid,
        cardPaid: opts?.cardPaid,
        digitalPaid: opts?.digitalPaid,
        walletRef: opts?.walletRef,
        items: builtItems,
      });
      const now = new Date();
      setPrintMode('invoice');
      setReceiptOrder({
        id: res.orderId,
        orderNumber: res.orderNumber,
        fiscalInvoiceNo: res.fiscalInvoiceNo,
        fiscalYear: settings.fiscalYear || getBsFiscalYear(now),
        bsDate: adToBs(now).iso,
        kotNumber: res.kotNumber,
        botNumber: res.botNumber,
        source: 'pos',
        fulfillment,
        deliveryChannel: fulfillment === 'dine_in' ? 'direct' : deliveryChannel,
        tableNumber: fulfillment === 'dine_in' ? tableNumber : undefined,
        customerId: selectedCustomer?.id,
        customerName: customerName.trim() || undefined,
        customerPan: customerPan.trim() || undefined,
        invoiceType: effectiveInvoiceType,
        items: builtItems,
        subtotal,
        discount: discountAmt,
        serviceCharge: totals.serviceCharge,
        taxableAmount: totals.taxableAmount,
        exemptAmount: totals.exemptAmount,
        tax: totals.vatAmount,
        tip: tipAmt,
        total: totals.total,
        cashPaid: opts?.cashPaid,
        cardPaid: opts?.cardPaid,
        digitalPaid: opts?.digitalPaid,
        walletRef: opts?.walletRef,
        status: 'new',
        paymentMethod: method === 'khata' ? 'khata' : markPaid ? method : 'unpaid',
        paymentStatus: method === 'khata' ? 'unpaid' : markPaid ? 'paid' : 'unpaid',
        locked: true,
        printCount: 1,
        cbmsStatus: 'local_ready',
        createdAt: now,
        updatedAt: now,
      });
      setCart([]);
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerPan('');
      setDiscountPct(0);
      setDiscountApproved(false);
      setRedeemPoints(0);
      setLoyaltyPhone('');
      setLoyaltySel({ card: null, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
      setTipAmt(0);
    } finally {
      setSending(false);
    }
  };

  const handlePostToRoom = async (res: { id: string; roomNumber: string; guestName: string }) => {
    if (cart.length === 0) return;
    const effectiveInvoiceType: InvoiceType =
      settings.taxRegMode === 'pan'
        ? 'pan_bill'
        : exceedsAbbreviatedLimit
          ? 'tax_invoice'
          : invoiceType;
    setSending(true);
    try {
      const builtItems = cart.map((c) => ({
        sku: c.item.sku,
        name: c.item.name,
        station: c.item.station,
        price: Number((c.item.price + c.modifiers.reduce((s, m) => s + m.priceDelta, 0)).toFixed(2)),
        qty: c.qty,
        note: c.note || undefined,
        modifiers: c.modifiers.length > 0 ? c.modifiers : undefined,
      }));
      const result = await placeOrder({
        source: 'pos',
        fulfillment: 'dine_in',
        deliveryChannel: 'direct',
        roomNumber: res.roomNumber,
        hotelReservationId: res.id,
        customerName: `${res.guestName} (Room ${res.roomNumber})`,
        customerPan: customerPan.trim() || undefined,
        discount: discountAmt,
        tip: tipAmt,
        invoiceType: effectiveInvoiceType,
        paymentMethod: 'room_folio',
        markPaid: false,
        items: builtItems,
      });
      await postFolioItem({
        reservationId: res.id,
        roomNumber: res.roomNumber,
        folioBucket: 'guest_extras',
        category: 'pos_fb',
        description: `POS Order #${result.orderNumber} (${builtItems.length} items)`,
        qty: 1,
        unitPrice: totals.total,
        posOrderId: result.orderId,
      });
      const now = new Date();
      setPrintMode('kot');
      setReceiptOrder({
        id: result.orderId,
        orderNumber: result.orderNumber,
        fiscalInvoiceNo:
          result.fiscalInvoiceNo ||
          buildFiscalInvoiceNo(settings.invoicePrefix || 'INV-', getBsFiscalYear(now), result.orderNumber),
        fiscalYear: settings.fiscalYear || getBsFiscalYear(now),
        bsDate: adToBs(now).iso,
        kotNumber: result.kotNumber,
        botNumber: result.botNumber,
        source: 'pos',
        fulfillment: 'dine_in',
        deliveryChannel: 'direct',
        roomNumber: res.roomNumber,
        hotelReservationId: res.id,
        customerName: `${res.guestName} (Room ${res.roomNumber})`,
        invoiceType: effectiveInvoiceType,
        items: builtItems,
        subtotal,
        discount: discountAmt,
        serviceCharge: totals.serviceCharge,
        taxableAmount: totals.taxableAmount,
        exemptAmount: totals.exemptAmount,
        tax: totals.vatAmount,
        tip: tipAmt,
        total: totals.total,
        status: 'new',
        paymentMethod: 'room_folio',
        paymentStatus: 'unpaid',
        locked: true,
        printCount: 1,
        cbmsStatus: 'local_ready',
        createdAt: now,
        updatedAt: now,
      });
      setRoomModalOpen(false);
      setCart([]);
      setSelectedCustomerId('');
      setCustomerName('');
      setCustomerPan('');
      setDiscountPct(0);
      setDiscountApproved(false);
      setRedeemPoints(0);
      setTipAmt(0);
      notify(`Posted ${formatMoney(totals.total)} to Room ${res.roomNumber} (${res.guestName}).`);
    } finally {
      setSending(false);
    }
  };

  const confirmSplit = async () => {
    if (!splitTarget) return;
    const cashVal = Math.max(0, Math.min(splitTarget.total, Number(splitCash) || 0));
    const cardVal = Math.max(0, Math.min(splitTarget.total - cashVal, Number(splitCard) || 0));
    const digitalVal = Number(Math.max(0, splitTarget.total - cashVal - cardVal).toFixed(2));
    if (splitTarget.mode === 'new') {
      await handleSubmit(true, 'split', { cashPaid: cashVal, cardPaid: cardVal, digitalPaid: digitalVal });
    } else if (splitTarget.order) {
      await settleOrderPayment(splitTarget.order, 'split', {
        cashPaid: cashVal,
        cardPaid: cardVal,
        digitalPaid: digitalVal,
      });
    }
    setSplitTarget(null);
    setSplitCash('');
    setSplitCard('');
  };

  const confirmWallet = async () => {
    if (!walletTarget) return;
    const refClean = walletRef.trim();
    if (walletTarget.mode === 'new') {
      await handleSubmit(true, walletTarget.method, {
        digitalPaid: walletTarget.total,
        walletRef: refClean || undefined,
      });
    } else if (walletTarget.order) {
      await settleOrderPayment(walletTarget.order, walletTarget.method, {
        digitalPaid: walletTarget.total,
        walletRef: refClean || undefined,
      });
    }
    setWalletTarget(null);
    setWalletRef('');
  };

  const foodItems = receiptOrder?.items.filter((i) => i.station !== 'Espresso Bar') || [];
  const barItems = receiptOrder?.items.filter((i) => i.station === 'Espresso Bar') || [];

  const getReceiptHeading = (o: OrderRecord) => {
    if (o.invoiceType === 'pan_bill' || settings.taxRegMode === 'pan') {
      return { np: 'प्यान बिल', en: 'PAN BILL' };
    }
    if (o.invoiceType === 'abbreviated_tax_invoice') {
      return { np: 'संक्षिप्त कर बीजक', en: 'ABBREVIATED TAX INVOICE' };
    }
    return { np: 'कर बीजक', en: 'TAX INVOICE' };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">POS Register</h2>
          <p className="text-sm text-[#4B5B54]">
            {settings.taxRegMode === 'pan'
              ? 'PAN-Only mode (0% VAT)'
              : settings.taxInclusive
                ? '13% VAT Inclusive pricing'
                : '13% VAT Exclusive pricing'}{' '}
            · Fonepay / eSewa / Khalti QR · Khata credit · KOT/BOT thermal slips.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StaffPinSwitcher
            contextLabel="POS"
            onSwitch={(op) => {
              notify(`Switched active POS operator to ${op.name}`);
              void logAuditEvent?.('PIN_OPERATOR_SWITCH', `POS operator switched to ${op.name} (${op.role})`);
            }}
          />
          <a
            href={`${window.location.origin}${window.location.pathname}?mode=customer_screen`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#047857] hover:text-white whitespace-nowrap"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            Customer Screen
          </a>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 xl:col-span-8 space-y-4">
          {/* Instant Search + View Toggle */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search item, Nepali name, or SKU..."
                className="w-full h-11 pl-9 pr-9 rounded-xl border border-[#DCE3DF] bg-white text-sm text-[#121A16] focus:border-[#047857] focus:outline-none"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="p-1 text-[#6D7D76] hover:text-[#121A16] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex items-center bg-white border border-[#DCE3DF] rounded-xl p-1">
              <button
                onClick={() => setLargeCards(true)}
                title="Large touch cards"
                className={`p-2 rounded-lg cursor-pointer ${largeCards ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                onClick={() => setLargeCards(false)}
                title="Compact grid"
                className={`p-2 rounded-lg cursor-pointer ${!largeCards ? 'bg-[#047857] text-white' : 'text-[#4B5B54]'}`}
              >
                <List className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {['All', 'Combos', ...MENU_CATEGORIES].map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-4 min-h-[42px] rounded-xl text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  category === cat
                    ? 'bg-[#047857] text-white'
                    : 'bg-white border border-[#DCE3DF] text-[#4B5B54] hover:border-[#047857]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {category === 'Combos' && availableMenu.length === 0 && (
            <div className="bg-white border border-dashed border-[#A7F3D0] rounded-xl p-6 text-center space-y-3">
              <p className="text-sm text-[#4B5B54]">
                No combo bundles yet. Add starter Nepal combos (Momo + Chiya Combo, Brunch + Espresso Set).
              </p>
              <button
                onClick={() => {
                  void saveMenuItem({
                    id: 'GL_CM_01',
                    sku: 'GL-CM-01',
                    name: 'Momo + Chiya Combo',
                    nameNp: 'मःम + चिया कम्बो',
                    category: 'Flatbreads',
                    station: 'Hot Kitchen',
                    price: 340,
                    cost: 115,
                    stockQty: 50,
                    available: true,
                    prepMinutes: 10,
                    imageUrl: '/src/assets/images/dish_momo_chiya_combo_1798023333914.jpg',
                    isCombo: true,
                    comboItems: 'Steam Momo (1 plate) + Masala Chiya (1 cup)',
                    description: 'Popular evening combo bundle.',
                  });
                  void saveMenuItem({
                    id: 'GL_CM_02',
                    sku: 'GL-CM-02',
                    name: 'Himalayan Breakfast Combo',
                    nameNp: 'हिमालयन ब्रेकफास्ट कम्बो',
                    category: 'Brunch',
                    station: 'Hot Kitchen',
                    price: 480,
                    cost: 160,
                    stockQty: 40,
                    available: true,
                    prepMinutes: 11,
                    imageUrl: '/src/assets/images/dish_himalayan_breakfast_1798023334517.jpg',
                    isCombo: true,
                    comboItems: 'Paratha + Masala Omelet + Spiced Potatoes + Chiya',
                    description: 'Morning value combo bundle.',
                  });
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Add Sample Combos
              </button>
            </div>
          )}

          {availableMenu.length === 0 ? (
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-10 text-center text-sm text-[#6D7D76]">
              No matching menu items for &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className={largeCards ? 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5' : 'grid grid-cols-2 sm:grid-cols-3 gap-2.5'}>
              {availableMenu.map((item) => (
                <div
                  key={item.id}
                  className={`rounded-xl bg-white border border-[#DCE3DF] hover:border-[#047857] active:scale-[0.99] transition-all flex flex-col justify-between overflow-hidden ${
                    largeCards ? 'min-h-[146px]' : 'p-3 min-h-[108px]'
                  }`}
                >
                  <button
                    onClick={() => addConfigured({ item, qty: 1, modifiers: [], note: '' })}
                    className={`text-left flex-1 cursor-pointer flex gap-3 ${largeCards ? 'p-4 pb-2.5' : ''}`}
                  >
                    {largeCards && item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-16 h-16 rounded-lg object-cover border border-[#DCE3DF] shrink-0"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-mono text-[#6D7D76]">
                        {item.sku}{item.isCombo ? ' · COMBO' : ''}
                      </p>
                      <p className={`font-display font-bold text-[#121A16] mt-0.5 leading-snug ${largeCards ? 'text-base' : 'text-sm'}`}>
                        {uiLang === 'ne' && item.nameNp ? item.nameNp : item.name}
                      </p>
                      {largeCards && item.nameNp && uiLang !== 'ne' && (
                        <p className="text-xs text-[#6D7D76] truncate">{item.nameNp}</p>
                      )}
                      {item.comboItems && (
                        <p className="text-[10px] text-[#047857] mt-0.5 line-clamp-1">{item.comboItems}</p>
                      )}
                    </div>
                  </button>
                  <div className={`flex items-center justify-between border-t border-[#DCE3DF] ${largeCards ? 'px-4 py-2.5 bg-[#F6F8F7]/60' : 'pt-2 mt-2'}`}>
                    <span className={`font-mono font-bold text-[#047857] tabular-nums ${largeCards ? 'text-base' : 'text-sm'}`}>
                      {formatMoney(item.price)}
                    </span>
                    <button
                      onClick={() => setCustomizing(item)}
                      title="Customize modifiers"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium text-[#4B5B54] hover:text-[#047857] hover:border-[#047857] cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      Mod
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {unpaidOrders.length > 0 && (
            <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7]">
                <h3 className="font-display text-sm font-semibold text-[#121A16]">
                  Open Unpaid Checks ({unpaidOrders.length})
                </h3>
              </div>
              <div className="divide-y divide-[#DCE3DF]">
                {unpaidOrders.slice(0, 6).map((ord) => (
                  <div key={ord.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <span className="font-mono text-sm font-semibold text-[#121A16] tabular-nums">
                        #{ord.orderNumber}
                      </span>
                      <span className="text-xs text-[#6D7D76] ml-2">
                        {ord.tableNumber ? `Table ${ord.tableNumber}` : ord.customerName || ord.source}
                        {ord.paymentMethod === 'khata' ? ' · Khata' : ''}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-sm font-semibold tabular-nums mr-1">{formatMoney(ord.total)}</span>
                      <button onClick={() => void settleOrderPayment(ord, 'cash')} className="px-2.5 py-1 rounded border border-[#DCE3DF] text-xs font-medium hover:bg-[#EFF4F1] cursor-pointer">Cash</button>
                      <button
                        onClick={() => setWalletTarget({ method: 'fonepay', mode: 'existing', order: ord, total: ord.total })}
                        className="px-2.5 py-1 rounded border border-[#DCE3DF] text-xs font-medium hover:bg-[#EFF4F1] cursor-pointer"
                      >
                        Fonepay
                      </button>
                      <button
                        onClick={() => {
                          setSplitCash((ord.total / 2).toFixed(2));
                          setSplitCard((ord.total / 2).toFixed(2));
                          setSplitTarget({ mode: 'existing', order: ord, total: ord.total });
                        }}
                        className="px-2.5 py-1 rounded border border-[#DCE3DF] text-xs font-medium hover:bg-[#EFF4F1] cursor-pointer"
                      >
                        Split
                      </button>
                      <button onClick={() => void settleOrderPayment(ord, 'card')} className="px-2.5 py-1 rounded bg-[#047857] text-white text-xs font-medium hover:bg-[#065F46] cursor-pointer">Card</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right: Ticket Panel */}
        <div className="lg:col-span-5 xl:col-span-4 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden lg:sticky lg:top-20">
          <div className="p-4 border-b border-[#DCE3DF] bg-[#F6F8F7] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <button
                onClick={handleHoldCurrentTab}
                disabled={cart.length === 0}
                className="flex-1 h-8 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] text-[#B45309] text-[11px] font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                Hold Tab
              </button>
              <button
                onClick={() => setHeldDrawerOpen(true)}
                className="flex-1 h-8 rounded-lg border border-[#DCE3DF] bg-white text-[#121A16] text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#EFF4F1] cursor-pointer"
              >
                <PlayCircle className="w-3.5 h-3.5 text-[#047857]" />
                Held ({heldTabs.length})
              </button>
              <button
                onClick={() => setBillSplitterOpen(true)}
                disabled={cart.length === 0}
                className="flex-1 h-8 rounded-lg border border-[#DCE3DF] bg-white text-[#121A16] text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-[#EFF4F1] disabled:opacity-40 cursor-pointer"
              >
                <Split className="w-3.5 h-3.5 text-[#047857]" />
                Split Bill
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['dine_in', 'Dine-In'],
                  ['pickup', 'Takeaway'],
                  ['delivery', 'Delivery'],
                ] as const
              ).map(([f, label]) => (
                <button
                  key={f}
                  onClick={() => setFulfillment(f)}
                  className={`py-2 rounded-lg text-xs font-semibold border cursor-pointer ${
                    fulfillment === f ? 'bg-[#047857] border-[#047857] text-white' : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {fulfillment === 'dine_in' ? (
              <select
                value={tableNumber}
                onChange={(e) => setTableNumber(Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium"
              >
                {tables.map((t) => (
                  <option key={t.id} value={t.number}>{t.label} ({t.zone})</option>
                ))}
              </select>
            ) : (
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    ['direct', 'Direct'],
                    ['foodmandu', 'Foodmandu'],
                    ['pathao', 'Pathao Food'],
                  ] as const
                ).map(([ch, label]) => (
                  <button
                    key={ch}
                    onClick={() => setDeliveryChannel(ch)}
                    className={`h-8 rounded-lg text-[11px] font-medium border cursor-pointer ${
                      deliveryChannel === ch
                        ? 'bg-[#ECFDF5] border-[#047857] text-[#047857]'
                        : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <select
                value={selectedCustomerId}
                onChange={(e) => handleSelectCustomer(e.target.value)}
                className="h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white text-xs"
              >
                <option value="">Walk-in / CRM</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} {(c.khataBalance ?? 0) > 0 ? `(Due)` : ''}
                  </option>
                ))}
              </select>
              <input
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Guest name"
                className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                value={customerPan}
                onChange={(e) => setCustomerPan(e.target.value.replace(/\D/g, '').slice(0, 9))}
                placeholder="Buyer 9-digit PAN"
                className="h-8 px-2.5 rounded-lg border border-[#DCE3DF] bg-white text-xs font-mono"
              />
              {settings.taxRegMode !== 'pan' ? (
                <select
                  value={invoiceType}
                  onChange={(e) => setInvoiceType(e.target.value as InvoiceType)}
                  className="h-8 px-2 rounded-lg border border-[#DCE3DF] bg-white text-[11px]"
                >
                  <option value="abbreviated_tax_invoice">Abbrev. (≤10k)</option>
                  <option value="tax_invoice">Full Tax Invoice</option>
                </select>
              ) : (
                <div className="h-8 px-2 rounded-lg border border-[#DCE3DF] bg-[#EFF4F1] text-[11px] text-[#4B5B54] flex items-center justify-center font-medium">
                  PAN Bill (0% VAT)
                </div>
              )}
            </div>

            {exceedsAbbreviatedLimit && (
              <div className="p-2 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[11px] text-[#B45309] flex items-start gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>Over रू 10,000 limit — auto-upgrading to full Tax Invoice. Add Buyer Name/PAN if applicable.</span>
              </div>
            )}
          </div>

          <div className="p-4 max-h-56 overflow-y-auto divide-y divide-[#DCE3DF]">
            {cart.length === 0 ? (
              <p className="text-xs text-[#6D7D76] text-center py-8">Tap menu tiles to build a ticket.</p>
            ) : (
              cart.map((c) => {
                const modPrice = c.modifiers.reduce((s, m) => s + m.priceDelta, 0);
                return (
                  <div key={c.cartKey} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#121A16] truncate">{c.item.name}</p>
                      {c.modifiers.length > 0 && (
                        <p className="text-[11px] text-[#047857] truncate">{c.modifiers.map((m) => m.name).join(' · ')}</p>
                      )}
                      <p className="text-xs font-mono text-[#6D7D76] tabular-nums">{formatMoney((c.item.price + modPrice) * c.qty)}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button onClick={() => updateQty(c.cartKey, -1)} className="w-7 h-7 rounded border border-[#DCE3DF] flex items-center justify-center cursor-pointer">
                        {c.qty === 1 ? <Trash2 className="w-3.5 h-3.5 text-[#B91C1C]" /> : <Minus className="w-3.5 h-3.5" />}
                      </button>
                      <span className="w-6 text-center text-xs font-mono tabular-nums">{c.qty}</span>
                      <button onClick={() => updateQty(c.cartKey, 1)} className="w-7 h-7 rounded border border-[#DCE3DF] flex items-center justify-center cursor-pointer">
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="p-4 border-t border-[#DCE3DF] bg-[#F6F8F7] space-y-2 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-between gap-1 text-[#4B5B54]">
                {t('discount', uiLang)} %
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={discountPct}
                  onChange={(e) => {
                    const nextVal = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                    if (nextVal > 0 && (settings.pinRequireDiscount ?? true) && !discountApproved) {
                      setPendingPinDiscount(nextVal);
                      return;
                    }
                    setDiscountPct(nextVal);
                  }}
                  className="w-16 h-7 px-2 rounded border border-[#DCE3DF] bg-white text-right font-mono"
                />
              </label>
              <label className="flex items-center justify-between gap-1 text-[#4B5B54]">
                Vol. Tip
                <input type="number" min={0} step="10" value={tipAmt} onChange={(e) => setTipAmt(Math.max(0, Number(e.target.value) || 0))} className="w-16 h-7 px-2 rounded border border-[#DCE3DF] bg-white text-right font-mono" />
              </label>
            </div>
            <LoyaltyLookupWidget
              orderAmount={Math.max(0, subtotal - (subtotal * discountPct) / 100)}
              phoneValue={loyaltyPhone}
              onPhoneChange={setLoyaltyPhone}
              selection={loyaltySel}
              onSelectionChange={(next) => {
                setLoyaltySel(next);
                if (next.redeemPoints > 0) setRedeemPoints(0);
              }}
              compact
            />
            {selectedCustomer && selectedCustomer.loyaltyPoints > 0 && !loyaltySel.card && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] text-[11px] text-[#047857]">
                <span>Redeem Pts ({selectedCustomer.loyaltyPoints} avail)</span>
                <input
                  type="number"
                  min={0}
                  max={selectedCustomer.loyaltyPoints}
                  value={redeemPoints}
                  onChange={(e) =>
                    setRedeemPoints(
                      Math.max(0, Math.min(selectedCustomer.loyaltyPoints, Math.round(Number(e.target.value) || 0)))
                    )
                  }
                  className="w-16 h-6 px-1.5 rounded border border-[#A7F3D0] bg-white text-right font-mono text-[#121A16]"
                />
              </div>
            )}
            <div className="flex justify-between text-[#4B5B54]"><span>Subtotal</span><span className="font-mono tabular-nums">{formatMoney(subtotal)}</span></div>
            {discountAmt > 0 && <div className="flex justify-between text-[#047857]"><span>Discount</span><span className="font-mono tabular-nums">-{formatMoney(discountAmt)}</span></div>}
            {totals.serviceCharge > 0 && (
              <div className="flex justify-between text-[#4B5B54]"><span>Service Charge</span><span className="font-mono tabular-nums">{formatMoney(totals.serviceCharge)}</span></div>
            )}
            {settings.taxRegMode === 'pan' ? (
              <div className="flex justify-between text-[#6D7D76]"><span>PAN Bill</span><span className="font-mono">No VAT</span></div>
            ) : (
              <>
                <div className="flex justify-between text-[#6D7D76]">
                  <span>Taxable {settings.taxInclusive ? '(Incl.)' : '(Excl.)'}</span>
                  <span className="font-mono tabular-nums">{formatMoney(totals.taxableAmount)}</span>
                </div>
                <div className="flex justify-between text-[#4B5B54]">
                  <span>{settings.taxLabel} ({(settings.taxRate * 100).toFixed(0)}%)</span>
                  <span className="font-mono tabular-nums">{formatMoney(totals.vatAmount)}</span>
                </div>
              </>
            )}
            <div className="flex justify-between text-base font-bold text-[#121A16] pt-1 border-t border-[#DCE3DF]">
              <span>Total</span><span className="font-mono tabular-nums">{formatMoney(totals.total)}</span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <button onClick={() => void handleSubmit(true, 'cash')} disabled={cart.length === 0 || sending} className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-[#DCE3DF] bg-white font-semibold hover:bg-[#EFF4F1] disabled:opacity-40 cursor-pointer">
                <Banknote className="w-3.5 h-3.5" />Cash
              </button>
              <button
                onClick={() => setWalletTarget({ method: 'fonepay', mode: 'new', total: totals.total })}
                disabled={cart.length === 0 || sending}
                className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] disabled:opacity-40 cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />Fonepay
              </button>
              <button onClick={() => void handleSubmit(true, 'card')} disabled={cart.length === 0 || sending} className="min-h-[38px] inline-flex items-center justify-center gap-1 rounded-lg border border-[#DCE3DF] bg-white font-semibold hover:bg-[#EFF4F1] disabled:opacity-40 cursor-pointer">
                <CreditCard className="w-3.5 h-3.5" />Card
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <button
                onClick={() => setWalletTarget({ method: 'esewa', mode: 'new', total: totals.total })}
                disabled={cart.length === 0 || sending}
                className="h-8 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-medium hover:bg-[#EFF4F1] disabled:opacity-40 cursor-pointer"
              >
                eSewa
              </button>
              <button
                onClick={() => setWalletTarget({ method: 'khalti', mode: 'new', total: totals.total })}
                disabled={cart.length === 0 || sending}
                className="h-8 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-medium hover:bg-[#EFF4F1] disabled:opacity-40 cursor-pointer"
              >
                Khalti
              </button>
              <button
                onClick={() => void handleSubmit(false, 'khata')}
                disabled={cart.length === 0 || sending}
                className="h-8 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-medium hover:bg-[#EFF4F1] disabled:opacity-40 inline-flex items-center justify-center gap-0.5 cursor-pointer"
              >
                <BookOpenCheck className="w-3 h-3 text-[#B45309]" />Khata
              </button>
              <button
                onClick={() => {
                  setSplitCash((totals.total / 2).toFixed(2));
                  setSplitCard((totals.total / 2).toFixed(2));
                  setSplitTarget({ mode: 'new', total: totals.total });
                }}
                disabled={cart.length === 0 || sending}
                className="h-8 rounded-lg border border-[#DCE3DF] bg-white text-[11px] font-medium hover:bg-[#EFF4F1] disabled:opacity-40 inline-flex items-center justify-center gap-0.5 cursor-pointer"
              >
                <Split className="w-3 h-3" />Split
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {settings.propertyMode !== 'restaurant' && (
                <button
                  onClick={() => setRoomModalOpen(true)}
                  disabled={cart.length === 0 || sending}
                  className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#047857] bg-white text-[#047857] font-semibold hover:bg-[#ECFDF5] disabled:opacity-40 cursor-pointer"
                >
                  <BedDouble className="w-3.5 h-3.5" />
                  Post to Room
                </button>
              )}
              <button
                onClick={() => void handleSubmit(false, 'unpaid')}
                disabled={cart.length === 0 || sending}
                className={`${settings.propertyMode === 'restaurant' ? 'sm:col-span-2' : ''} w-full min-h-[36px] rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] font-semibold hover:bg-[#047857] hover:text-white disabled:opacity-40 cursor-pointer`}
              >
                {t('send_kot', uiLang)}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Post to Hotel Room Folio Modal */}
      {roomModalOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16] inline-flex items-center gap-1.5">
                <BedDouble className="w-4 h-4 text-[#047857]" />
                Post Bill to Room Folio
              </h3>
              <button onClick={() => setRoomModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#4B5B54]">
              Total to charge: <strong className="font-mono text-[#047857]">{formatMoney(totals.total)}</strong>
            </p>
            <div className="max-h-64 overflow-y-auto divide-y divide-[#DCE3DF] border border-[#DCE3DF] rounded-lg">
              {activeCheckedInReservations.length === 0 ? (
                <div className="p-4 text-center text-xs text-[#6D7D76]">
                  No rooms currently checked in. Check in a guest from Hotel Front Desk first.
                </div>
              ) : (
                activeCheckedInReservations.map((res) => (
                  <button
                    key={res.id}
                    disabled={sending}
                    onClick={() => void handlePostToRoom(res)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left hover:bg-[#ECFDF5] transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <div>
                      <p className="font-mono text-xs font-bold text-[#121A16]">Room {res.roomNumber}</p>
                      <p className="text-xs text-[#4B5B54]">{res.guestName}</p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#047857]">
                      Charge &rarr;
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {customizing && (
        <CustomizeItemModal
          item={customizing}
          onClose={() => setCustomizing(null)}
          onConfirm={addConfigured}
        />
      )}

      {/* Digital Wallet / Fonepay QR Modal */}
      {walletTarget && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-4 text-center">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16] capitalize inline-flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-[#047857]" />
                {walletTarget.method === 'fonepay' ? 'Fonepay QR' : walletTarget.method}
              </h3>
              <button onClick={() => setWalletTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="font-mono text-lg font-bold text-[#047857] tabular-nums">{formatMoney(walletTarget.total)}</p>
            {qrUrl && (
              <img src={qrUrl} alt="Merchant Payment QR" className="mx-auto w-44 h-44 rounded-lg border border-[#DCE3DF] p-2 bg-white" />
            )}
            <p className="text-[11px] text-[#6D7D76]">
              {settings.fonepayLabel || settings.restaurantName}
              {walletTarget.method === 'esewa' && settings.esewaId ? ` · ID: ${settings.esewaId}` : ''}
              {walletTarget.method === 'khalti' && settings.khaltiId ? ` · ID: ${settings.khaltiId}` : ''}
              {walletTarget.method === 'bank' && settings.bankAccountInfo ? ` · ${settings.bankAccountInfo}` : ''}
            </p>
            <input
              value={walletRef}
              onChange={(e) => setWalletRef(e.target.value)}
              placeholder="Transaction Ref / Txn ID (manual verify)"
              className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] text-xs font-mono"
            />
            <button onClick={() => void confirmWallet()} className="w-full py-2.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer">
              Confirm Payment Received
            </button>
          </div>
        </div>
      )}

      {/* Split Payment Modal */}
      {splitTarget && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-white rounded-xl border border-[#DCE3DF] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-[#121A16]">Split Payment</h3>
              <button onClick={() => setSplitTarget(null)} className="cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <p className="font-mono text-sm font-bold text-[#047857] tabular-nums">Total Due: {formatMoney(splitTarget.total)}</p>
            <div>
              <label className="block text-xs text-[#6D7D76] mb-1">Cash Portion</label>
              <input type="number" step="0.01" value={splitCash} onChange={(e) => setSplitCash(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono text-xs" />
            </div>
            <div>
              <label className="block text-xs text-[#6D7D76] mb-1">Card Portion</label>
              <input type="number" step="0.01" value={splitCard} onChange={(e) => setSplitCard(e.target.value)} className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono text-xs" />
            </div>
            <div className="flex justify-between text-xs font-mono text-[#4B5B54] pt-1">
              <span>Remaining Digital (QR):</span>
              <strong>{formatMoney(Math.max(0, splitTarget.total - (Number(splitCash) || 0) - (Number(splitCard) || 0)))}</strong>
            </div>
            <button onClick={() => void confirmSplit()} className="w-full py-2.5 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] cursor-pointer">
              Complete Split Payment
            </button>
          </div>
        </div>
      )}

      {/* Bilingual Receipt / 80mm KOT / BOT Modal */}
      {receiptOrder && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#DCE3DF] flex items-center justify-between gap-2 print:hidden">
              <div className="flex gap-1">
                {(
                  [
                    ['invoice', 'Bill'],
                    ['kot', `KOT (${foodItems.length})`],
                    ['bot', `BOT (${barItems.length})`],
                  ] as const
                ).map(([m, label]) => (
                  <button
                    key={m}
                    onClick={() => setPrintMode(m)}
                    className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer ${
                      printMode === m ? 'bg-[#047857] text-white' : 'bg-[#F6F8F7] text-[#4B5B54]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button onClick={() => setReceiptOrder(null)} className="p-1 hover:bg-[#EFF4F1] rounded cursor-pointer"><X className="w-4 h-4" /></button>
            </div>

            {printMode === 'invoice' && (
              <div className="p-5 font-mono text-xs space-y-2 print-area print-thermal-80 max-h-[70vh] overflow-y-auto">
                <div className="text-center border-b border-dashed border-[#121A16] pb-2">
                  {(receiptOrder.printCount ?? 0) > 0 && (
                    <p className="text-[10px] font-bold tracking-wider text-[#B45309] border border-dashed border-[#B45309] py-0.5 mb-1.5 uppercase">
                      COPY OF ORIGINAL · प्रतिलिपि (#{(receiptOrder.printCount ?? 0) + 1})
                    </p>
                  )}
                  <p className="font-bold text-xs text-[#047857]">
                    {getReceiptHeading(receiptOrder).np} / {getReceiptHeading(receiptOrder).en}
                  </p>
                  <p className="font-display font-bold text-base text-[#121A16] mt-0.5">{settings.restaurantName}</p>
                  <p className="text-[11px] text-[#6D7D76]">{settings.address}</p>
                  {settings.phone && <p className="text-[10px] text-[#6D7D76]">Tel: {settings.phone}</p>}
                  {settings.taxId && <p className="text-[11px] font-semibold text-[#121A16]">PAN/VAT: {settings.taxId}</p>}
                  <p className="mt-1 font-bold text-[#121A16]">{receiptOrder.fiscalInvoiceNo || `#${receiptOrder.orderNumber}`}</p>
                  <p className="text-[10px] text-[#6D7D76]">
                    BS: {receiptOrder.bsDate || adToBs(receiptOrder.createdAt).iso} · AD: {receiptOrder.createdAt.toISOString().slice(0, 10)}
                  </p>
                  <p className="text-[10px] text-[#6D7D76]">
                    {receiptOrder.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    {receiptOrder.tableNumber ? ` · Table ${receiptOrder.tableNumber}` : ` · ${receiptOrder.fulfillment.toUpperCase()}`}
                  </p>
                  {(receiptOrder.customerName || receiptOrder.customerPan) && (
                    <div className="mt-1 pt-1 border-t border-dotted border-[#DCE3DF] text-[10px] text-[#121A16]">
                      {receiptOrder.customerName && <p>Buyer: {receiptOrder.customerName}</p>}
                      {receiptOrder.customerPan && <p>Buyer PAN: {receiptOrder.customerPan}</p>}
                    </div>
                  )}
                </div>

                <div className="space-y-1.5 border-b border-dashed border-[#121A16] pb-2">
                  <div className="flex justify-between text-[10px] font-bold border-b border-dotted border-[#C3CEC8] pb-0.5">
                    <span>Qty × Item / विवरण</span>
                    <span>Amt</span>
                  </div>
                  {receiptOrder.items.map((i, idx) => {
                    const matchedMenu = menu.find((m) => m.sku === i.sku);
                    return (
                      <div key={idx}>
                        <div className="flex justify-between gap-2">
                          <span>
                            {i.qty}× {i.name}
                            {matchedMenu?.nameNp && (
                              <span className="block text-[10px] text-[#6D7D76] pl-4">{matchedMenu.nameNp}</span>
                            )}
                          </span>
                          <span className="tabular-nums shrink-0">{formatMoney(i.price * i.qty)}</span>
                        </div>
                        {i.modifiers && i.modifiers.length > 0 && (
                          <p className="text-[10px] text-[#6D7D76] pl-4">+ {i.modifiers.map((m) => m.name).join(', ')}</p>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatMoney(receiptOrder.subtotal)}</span></div>
                  {receiptOrder.discount > 0 && <div className="flex justify-between"><span>Discount</span><span className="tabular-nums">-{formatMoney(receiptOrder.discount)}</span></div>}
                  {(receiptOrder.serviceCharge ?? 0) > 0 && <div className="flex justify-between"><span>Service Chg</span><span className="tabular-nums">{formatMoney(receiptOrder.serviceCharge ?? 0)}</span></div>}
                  {settings.taxRegMode !== 'pan' && (
                    <>
                      <div className="flex justify-between text-[#6D7D76]"><span>Taxable Amt</span><span className="tabular-nums">{formatMoney(receiptOrder.taxableAmount ?? 0)}</span></div>
                      <div className="flex justify-between"><span>{settings.taxLabel} ({Math.round((settings.taxRate ?? 0.13) * 100)}%)</span><span className="tabular-nums">{formatMoney(receiptOrder.tax)}</span></div>
                    </>
                  )}
                  {(receiptOrder.tip ?? 0) > 0 && <div className="flex justify-between"><span>Vol. Tip</span><span className="tabular-nums">{formatMoney(receiptOrder.tip ?? 0)}</span></div>}
                  <div className="flex justify-between font-bold text-sm pt-1 border-t border-b border-dashed border-[#121A16] py-1">
                    <span>TOTAL</span><span className="tabular-nums">{formatMoney(receiptOrder.total)}</span>
                  </div>
                  <p className="text-[9.5px] italic text-[#4B5B54] leading-snug pt-0.5">
                    In Words: {numberToWordsNpr(receiptOrder.total)}
                  </p>
                  <p className="text-[10px] text-[#6D7D76] text-center capitalize pt-1">
                    Paid: {receiptOrder.paymentMethod} {receiptOrder.walletRef ? `· Ref: ${receiptOrder.walletRef}` : ''}
                    {receiptOrder.paymentMethod === 'split' ? ` · Cash ${formatMoney(receiptOrder.cashPaid ?? 0)} / Card ${formatMoney(receiptOrder.cardPaid ?? 0)} / QR ${formatMoney(receiptOrder.digitalPaid ?? 0)}` : ''}
                  </p>
                </div>

                {/* Guest Feedback QR on Receipt */}
                {feedbackQrUrl && (
                  <div className="pt-2 border-t border-dashed border-[#C3CEC8] text-center space-y-1">
                    <p className="text-[10px] font-bold text-[#121A16]">Rate Your Experience · सुझाव दिनुहोस्</p>
                    <img src={feedbackQrUrl} alt="Feedback Survey QR" className="mx-auto w-20 h-20 border border-[#DCE3DF] p-1 bg-white" />
                    <p className="text-[9px] text-[#6D7D76]">Scan to leave quick feedback</p>
                  </div>
                )}

                {settings.receiptFooter && (
                  <p className="text-[9.5px] text-[#6D7D76] text-center pt-1 border-t border-dotted border-[#DCE3DF]">
                    {settings.receiptFooter}
                  </p>
                )}
              </div>
            )}

            {(printMode === 'kot' || printMode === 'bot') && (
              <div className="p-5 font-mono text-xs space-y-2.5 print-area print-thermal-80">
                <div className="text-center border-b-2 border-dashed border-[#121A16] pb-2">
                  <p className="font-bold text-base tracking-wide">
                    {printMode === 'kot'
                      ? `KOT #${receiptOrder.kotNumber || receiptOrder.orderNumber} · KITCHEN`
                      : `BOT #${receiptOrder.botNumber || receiptOrder.orderNumber} · BAR`}
                  </p>
                  <p className="text-sm font-bold mt-0.5">
                    {receiptOrder.tableNumber ? `TABLE ${receiptOrder.tableNumber}` : receiptOrder.fulfillment.toUpperCase()}
                    {receiptOrder.deliveryChannel && receiptOrder.deliveryChannel !== 'direct'
                      ? ` · ${receiptOrder.deliveryChannel.toUpperCase()}`
                      : ''}
                  </p>
                  <p className="text-[10px] text-[#6D7D76]">
                    BS {receiptOrder.bsDate || adToBs(receiptOrder.createdAt).iso} · {receiptOrder.createdAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <div className="space-y-1.5">
                  {(printMode === 'kot' ? foodItems : barItems).length === 0 ? (
                    <p className="text-center text-[#6D7D76] py-4">No items for this station.</p>
                  ) : (
                    (printMode === 'kot' ? foodItems : barItems).map((i, idx) => {
                      const matchedMenu = menu.find((m) => m.sku === i.sku);
                      return (
                        <div key={idx} className="border-b border-dashed border-[#DCE3DF] pb-1.5">
                          <p className="font-bold text-sm leading-tight">
                            {i.qty}× {i.name}
                          </p>
                          {matchedMenu?.nameNp && (
                            <p className="text-[11px] text-[#4B5B54] pl-4">{matchedMenu.nameNp}</p>
                          )}
                          {i.modifiers?.length ? <p className="text-[10px] pl-4">+ {i.modifiers.map((m) => m.name).join(', ')}</p> : null}
                          {i.note && <p className="text-[10px] font-bold pl-4">Note: {i.note}</p>}
                        </div>
                      );
                    })
                  )}
                </div>
                <div className="pt-1.5 border-t border-dashed border-[#121A16] flex justify-between text-[11px] font-bold">
                  <span>Total Qty</span>
                  <span>
                    {(printMode === 'kot' ? foodItems : barItems).reduce((s, i) => s + i.qty, 0)} items
                  </span>
                </div>
              </div>
            )}

            <div className="px-5 py-3 bg-[#F6F8F7] border-t border-[#DCE3DF] flex gap-2 print:hidden">
              <a
                href={buildWhatsAppBillUrl(receiptOrder, settings, formatMoney)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#047857] hover:text-white"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
              <button
                onClick={async () => {
                  if (printMode === 'invoice') {
                    const nextCount = await recordInvoiceReprint(receiptOrder);
                    setReceiptOrder((prev) => (prev ? { ...prev, printCount: nextCount } : null));
                  }
                  setTimeout(() => window.print(), 80);
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-medium cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />Print 80mm
              </button>
              <button onClick={() => setReceiptOrder(null)} className="px-3 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium cursor-pointer">Close</button>
            </div>
          </div>
        </div>
      )}

      {pendingPinDiscount !== null && (
        <ManagerPinModal
          title="Manager PIN — POS Discount"
          description={`Authorize applying a ${pendingPinDiscount}% discount to this order`}
          expectedPin={settings.managerPin || '1234'}
          onClose={() => setPendingPinDiscount(null)}
          onSuccess={() => {
            const val = pendingPinDiscount;
            setPendingPinDiscount(null);
            setDiscountApproved(true);
            setDiscountPct(val);
            void logAuditEvent('pin_override_discount', `Approved ${val}% POS discount`);
          }}
        />
      )}

      {billSplitterOpen && cart.length > 0 && (
        <PosBillSplitterModal
          items={cart}
          total={totals.total}
          vatAmount={totals.vatAmount}
          formatMoney={formatMoney}
          onClose={() => setBillSplitterOpen(false)}
        />
      )}

      {heldDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-[#121A16]/40 flex justify-end">
          <div className="w-full max-w-sm bg-white h-full border-l border-[#DCE3DF] flex flex-col">
            <div className="px-5 py-4 border-b border-[#DCE3DF] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121A16]">
                Held / Parked Tabs ({heldTabs.length})
              </h3>
              <button onClick={() => setHeldDrawerOpen(false)} className="cursor-pointer p-1">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {heldTabs.length === 0 ? (
                <p className="text-xs text-[#6D7D76] text-center py-10">
                  No held tabs. Use &ldquo;Hold Tab&rdquo; to park an open order and serve the next guest fast.
                </p>
              ) : (
                heldTabs.map((tab) => {
                  const sum = tab.cart.reduce(
                    (s, i) =>
                      s + (i.item.price + i.modifiers.reduce((ms, m) => ms + m.priceDelta, 0)) * i.qty,
                    0
                  );
                  return (
                    <div key={tab.id} className="border border-[#DCE3DF] rounded-xl p-3.5 space-y-2 bg-[#F6F8F7] text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[#121A16]">{tab.label}</p>
                          <p className="text-[11px] text-[#6D7D76] font-mono">
                            Held {tab.savedAt} · {tab.cart.length} item(s)
                          </p>
                        </div>
                        <span className="font-mono font-bold text-[#047857]">{formatMoney(sum)}</span>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleResumeHeldTab(tab)}
                          className="flex-1 py-1.5 rounded-lg bg-[#047857] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />Resume
                        </button>
                        <button
                          onClick={() => setHeldTabs((prev) => prev.filter((x) => x.id !== tab.id))}
                          className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] bg-white text-[#B91C1C] cursor-pointer"
                          title="Delete held tab"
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
        </div>
      )}
    </div>
  );
}
