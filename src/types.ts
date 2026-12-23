export type MenuCategory =
  | 'Brunch'
  | 'Bowls & Salads'
  | 'Flatbreads'
  | 'Espresso Bar'
  | 'Pastries';

export type KitchenStation = 'Hot Kitchen' | 'Espresso Bar' | 'Bakery';

export type TableZone = 'Main Floor' | 'Window' | 'Patio' | 'Counter';

export type TableStatus = 'available' | 'occupied' | 'billing' | 'reserved';

export type OrderSource = 'storefront' | 'table_qr' | 'room_qr' | 'pos';

export type FulfillmentType = 'dine_in' | 'pickup' | 'delivery';

export type OrderStatus = 'new' | 'preparing' | 'ready' | 'served' | 'cancelled';

export type PaymentMethod =
  | 'unpaid'
  | 'cash'
  | 'card'
  | 'fonepay'
  | 'esewa'
  | 'khalti'
  | 'bank'
  | 'khata'
  | 'room_folio'
  | 'split'
  | 'online';

export type TaxRegMode = 'pan' | 'vat';
export type InvoiceType = 'tax_invoice' | 'abbreviated_tax_invoice' | 'pan_bill';
export type DeliveryChannel = 'direct' | 'foodmandu' | 'pathao';
export type CbmsStatus = 'local_ready' | 'pending_offline' | 'synced';
export type VoiceLang = 'en-US' | 'ne-NP';

export type PaymentStatus = 'unpaid' | 'paid';

export type StaffAlertType =
  | 'new_order'
  | 'order_ready'
  | 'waiter_call'
  | 'bill_request'
  | 'housekeeping_request'
  | 'room_service'
  | 'low_stock'
  | 'reservation';

export type StaffRole = 'admin' | 'manager' | 'front_desk' | 'housekeeping' | 'kitchen' | 'server';

export type PropertyMode = 'restaurant' | 'hotel' | 'both';

export type ExpenseCategory =
  | 'Produce'
  | 'Dairy'
  | 'Beverage'
  | 'Bakery'
  | 'Payroll'
  | 'Rent'
  | 'Utilities'
  | 'Packaging'
  | 'Maintenance'
  | 'Marketing'
  | 'Other';

export type AppView =
  | 'storefront'
  | 'table_qr'
  | 'room_qr'
  | 'track'
  | 'feedback'
  | 'dashboard'
  | 'sales'
  | 'purchases'
  | 'wastage'
  | 'customers'
  | 'suppliers'
  | 'staff_hr'
  | 'branches'
  | 'frontpage'
  | 'team'
  | 'settings'
  | 'excel'
  | 'pos'
  | 'floor_map'
  | 'kds'
  | 'accounting'
  | 'qr_studio'
  | 'alerts'
  | 'hotel_frontdesk'
  | 'hotel_housekeeping'
  | 'hotel_night_audit'
  | 'hotel_kyc_register'
  | 'hotel_banquet'
  | 'hotel_qr';

export interface MenuItem {
  id: string;
  sku: string;
  name: string;
  nameNp?: string;
  category: MenuCategory;
  station: KitchenStation;
  price: number;
  cost: number;
  stockQty: number;
  available: boolean;
  isCombo?: boolean;
  comboItems?: string; // comma-separated SKUs included in combo
  description: string;
  imageUrl: string;
  prepMinutes: number;
  updatedAt?: Date | null;
}

export interface ModifierOption {
  id: string;
  code: string;
  group: string;
  name: string;
  priceDelta: number;
  costDelta: number;
  selectionType: 'single' | 'multi';
  /** Comma-separated categories or "All" */
  categories: string;
  available: boolean;
  updatedAt?: Date | null;
}

export interface SelectedModifier {
  code: string;
  group: string;
  name: string;
  priceDelta: number;
  costDelta: number;
}

export interface RecipeMapping {
  id: string;
  menuSku: string;
  ingredientSku: string;
  qtyPerServing: number;
  updatedAt?: Date | null;
}

export interface ExpenseEntry {
  id: string;
  date: string;
  bsDate?: string;
  category: ExpenseCategory;
  vendor: string;
  vendorPan?: string;
  billNo?: string;
  description: string;
  amount: number;
  taxAmount: number;
  exemptAmount?: number;
  paymentMethod: 'cash' | 'card' | 'bank' | 'fonepay' | 'esewa' | 'khalti';
  reference: string;
  branchId?: string;
  createdAt?: Date | null;
}

export interface ShiftCloseRecord {
  id: string;
  date: string;
  bsDate?: string;
  fiscalYear?: string;
  openedBy: string;
  openingFloat: number;
  cashSales: number;
  cardSales: number;
  fonepaySales?: number;
  esewaSales?: number;
  khaltiSales?: number;
  bankSales?: number;
  khataIssued?: number;
  khataCollected?: number;
  onlineSales: number;
  cashExpenses: number;
  expectedCash: number;
  countedCash: number;
  variance: number;
  notes: string;
  closedAt: Date;
}

export interface CouponCode {
  id: string;
  code: string;
  discountType: 'percent' | 'fixed';
  value: number;
  minSubtotal: number;
  active: boolean;
  description: string;
  updatedAt?: Date | null;
}

export interface TableReservation {
  id: string;
  guestName: string;
  guestPhone?: string;
  partySize: number;
  date: string;
  time: string;
  zone: TableZone | 'Any';
  notes?: string;
  status: 'pending' | 'confirmed' | 'seated' | 'cancelled';
  createdAt: Date;
}

export interface RestaurantSettings {
  restaurantName: string;
  currencySymbol: string;
  taxLabel: string;
  taxRate: number;
  address: string;
  hours: string;
  phone?: string;
  email?: string;
  taxId?: string;
  receiptFooter?: string;
  loyaltyPointsPerUnit?: number;
  invoicePrefix?: string;
  poPrefix?: string;
  // Nepal-first localization & IRD readiness
  countryPreset?: 'NP' | 'CUSTOM';
  currencyFormat?: 'western' | 'nepali';
  taxRegMode?: TaxRegMode;
  taxInclusive?: boolean;
  allowAbbreviatedInvoice?: boolean;
  serviceChargeEnabled?: boolean;
  serviceChargeRate?: number;
  showBsDates?: boolean;
  fiscalYear?: string;
  voiceLang?: VoiceLang;
  fonepayQrData?: string;
  fonepayLabel?: string;
  esewaId?: string;
  khaltiId?: string;
  bankAccountInfo?: string;
  foodmanduCommissionPct?: number;
  pathaoCommissionPct?: number;
  // Phase 5 additions
  uiLang?: 'en' | 'ne';
  managerPin?: string;
  pinRequireDiscount?: boolean;
  pinRequireVoid?: boolean;
  loyaltyPointValue?: number; // currency value per 1 redeemed point (default 1 NPR)
  loyaltyEnabled?: boolean;
  wifiSsid?: string;
  wifiPassword?: string;
  wifiEncryption?: 'WPA' | 'WEP' | 'nopass';
  feedbackUrl?: string;
  // Hotel PMS settings
  propertyMode?: PropertyMode;
  checkInTime?: string;
  checkOutTime?: string;
  hotelBusinessDate?: string;
}

export type LoyaltyTierId = 'bronze' | 'silver' | 'gold' | 'platinum';

export interface LoyaltyCardPublic {
  phoneKey: string;
  firstName: string;
  points: number;
  lifetimePoints: number;
  totalOrders: number;
  tierId: LoyaltyTierId;
  updatedAt?: Date | null;
}

export interface CustomerFeedback {
  id: string;
  orderNumber?: number;
  guestName?: string;
  guestPhone?: string;
  ratingOverall: number;
  ratingFood: number;
  ratingService: number;
  comment?: string;
  createdAt: Date;
}

export interface FrontpageConfig {
  bannerEnabled: boolean;
  bannerText: string;
  heroEyebrow: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  heroSecondaryCta: string;
  heroImageUrl: string;
  promoHighlight: string;
  menuTitle: string;
  menuSubtitle: string;
  showStockBadge: boolean;
  showReserveButton: boolean;
  showCustomizeButton: boolean;
  storyEnabled: boolean;
  storyTitle: string;
  storyBody: string;
  contactPhone: string;
  contactEmail: string;
  instagramHandle: string;
  footerNote: string;
}

export type SupplierPaymentTerms = 'COD' | 'Net 7' | 'Net 15' | 'Net 30';

export interface Supplier {
  id: string;
  code: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  category: string;
  taxId: string;
  vatRegistered?: boolean;
  paymentTerms: SupplierPaymentTerms;
  openingBalance: number;
  active: boolean;
  notes: string;
  updatedAt?: Date | null;
}

export interface PurchaseLineItem {
  sku: string;
  ingredient: string;
  unit: string;
  qty: number;
  unitCost: number;
  taxRate: number;
}

export type PurchaseOrderStatus = 'draft' | 'ordered' | 'received' | 'cancelled';

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierId: string;
  supplierName: string;
  supplierPan?: string;
  vendorBillNo?: string;
  orderDate: string;
  bsDate?: string;
  expectedDate: string;
  items: PurchaseLineItem[];
  subtotal: number;
  exemptAmount?: number;
  taxAmount: number;
  total: number;
  amountPaid: number;
  paymentMethod: 'unpaid' | 'cash' | 'card' | 'bank';
  paymentStatus: 'unpaid' | 'partial' | 'paid';
  status: PurchaseOrderStatus;
  notes: string;
  branchId?: string;
  receivedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type CustomerSegment = 'Regular' | 'VIP' | 'Corporate' | 'Wholesale';

export interface CustomerRecord {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  panNumber?: string;
  segment: CustomerSegment;
  loyaltyPoints: number;
  lifetimeLoyaltyPoints?: number;
  loyaltyTier?: LoyaltyTierId;
  khataBalance?: number;
  creditLimit?: number;
  totalOrders: number;
  totalSpent: number;
  lastOrderDate?: string;
  notes: string;
  updatedAt?: Date | null;
}

export interface ReprintAuditEntry {
  by: string;
  at: string;
  copyNumber: number;
}

export interface CreditNoteRecord {
  id: string;
  creditNoteNo: string;
  fiscalYear: string;
  originalOrderId: string;
  originalInvoiceNo: string;
  originalBsDate?: string;
  bsDate: string;
  adDate: string;
  customerName: string;
  customerPan?: string;
  reason: string;
  taxableAmount: number;
  exemptAmount: number;
  vatAmount: number;
  total: number;
  issuedBy: string;
  printCount: number;
  cbmsStatus: CbmsStatus;
  createdAt: Date;
}

export interface KhataLedgerEntry {
  id: string;
  customerId: string;
  customerName: string;
  type: 'charge' | 'payment';
  amount: number;
  method: 'khata' | 'cash' | 'fonepay' | 'esewa' | 'khalti' | 'card' | 'bank';
  reference?: string;
  bsDate: string;
  adDate: string;
  orderId?: string;
  notes?: string;
  recordedBy: string;
  createdAt: Date;
}

export interface StaffMemberRecord {
  id: string;
  username?: string;
  email: string;
  displayName: string;
  role: StaffRole;
  active: boolean;
  createdAt?: Date | null;
}

export interface DiningTable {
  id: string;
  number: number;
  label: string;
  zone: TableZone;
  seats: number;
  status: TableStatus;
  activeOrderId?: string;
  floorX?: number;
  floorY?: number;
  mergedWith?: number;
  updatedAt?: Date | null;
}

export interface WastageLogEntry {
  id: string;
  ingredientSku: string;
  ingredientName: string;
  qty: number;
  unit: string;
  unitCost: number;
  totalCost: number;
  reason: 'Spoiled' | 'Overcooked' | 'Spilled' | 'Expired' | 'Staff Meal' | 'Other';
  notes?: string;
  loggedBy: string;
  bsDate: string;
  adDate: string;
  branchId?: string;
  createdAt: Date;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actor: string;
  details: string;
  branchId?: string;
  createdAt: Date;
}

export interface StaffAttendanceEntry {
  id: string;
  staffEmail: string;
  staffName: string;
  date: string;
  bsDate: string;
  status: 'present' | 'half_day' | 'absent' | 'leave';
  clockIn?: string;
  clockOut?: string;
  baseSalary?: number;
  branchId?: string;
  createdAt: Date;
}

export interface StaffAdvanceEntry {
  id: string;
  staffEmail: string;
  staffName: string;
  amount: number;
  type: 'peshki' | 'bonus' | 'tip_payout';
  date: string;
  bsDate: string;
  notes?: string;
  recordedBy: string;
  createdAt: Date;
}

export interface BranchRecord {
  id: string;
  code: string;
  name: string;
  address: string;
  phone: string;
  active: boolean;
  createdAt?: Date | null;
}

export interface StockTransferRecord {
  id: string;
  fromBranch: string;
  toBranch: string;
  ingredientSku: string;
  ingredientName: string;
  qty: number;
  unit: string;
  bsDate: string;
  adDate: string;
  notes?: string;
  transferredBy: string;
  createdAt: Date;
}

export interface OrderLineItem {
  sku: string;
  name: string;
  station: KitchenStation;
  price: number;
  unitCost?: number;
  qty: number;
  note?: string;
  modifiers?: SelectedModifier[];
}

export interface OrderRecord {
  id: string;
  orderNumber: number;
  source: OrderSource;
  fulfillment: FulfillmentType;
  deliveryChannel?: DeliveryChannel;
  tableNumber?: number;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  customerPan?: string;
  deliveryAddress?: string;
  items: OrderLineItem[];
  notes?: string;
  couponCode?: string;
  subtotal: number;
  discount: number;
  serviceCharge?: number;
  taxableAmount?: number;
  exemptAmount?: number;
  tax: number;
  tip?: number;
  total: number;
  cashPaid?: number;
  cardPaid?: number;
  digitalPaid?: number;
  walletRef?: string;
  commissionRatePct?: number;
  commissionAmount?: number;
  commissionVat?: number;
  invoiceType?: InvoiceType;
  fiscalYear?: string;
  fiscalInvoiceNo?: string;
  bsDate?: string;
  kotNumber?: number;
  botNumber?: number;
  locked?: boolean;
  printCount?: number;
  reprintAuditLog?: ReprintAuditEntry[];
  cbmsStatus?: CbmsStatus;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  branchId?: string;
  loyaltyPointsRedeemed?: number;
  loyaltyPointsEarned?: number;
  loyaltyDiscount?: number;
  loyaltyTier?: LoyaltyTierId;
  loyaltyRewardTierId?: string;
  roomNumber?: string;
  hotelReservationId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrderStatusPublic {
  id: string;
  orderNumber: number;
  source: OrderSource;
  fulfillment: FulfillmentType;
  tableNumber?: number;
  itemCount: number;
  total: number;
  status: OrderStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface InventoryItem {
  id: string;
  sku: string;
  ingredient: string;
  category: string;
  unit: string;
  onHand: number;
  reorderLevel: number;
  unitCost: number;
  supplier: string;
  updatedAt?: Date | null;
}

export interface StaffAlert {
  id: string;
  type: StaffAlertType;
  tableNumber?: number;
  orderNumber?: number;
  message: string;
  read: boolean;
  acknowledgedBy?: string;
  createdAt: Date;
}

export interface CartItem {
  cartKey: string;
  item: MenuItem;
  qty: number;
  note: string;
  modifiers: SelectedModifier[];
}

export interface VoiceLogEntry {
  id: string;
  text: string;
  timestamp: Date;
  kind: 'new_order' | 'order_ready' | 'waiter_call' | 'bill_request' | 'test';
}

export const MENU_CATEGORIES: MenuCategory[] = [
  'Brunch',
  'Bowls & Salads',
  'Flatbreads',
  'Espresso Bar',
  'Pastries',
];

export const KITCHEN_STATIONS: KitchenStation[] = [
  'Hot Kitchen',
  'Espresso Bar',
  'Bakery',
];

export const TABLE_ZONES: TableZone[] = [
  'Main Floor',
  'Window',
  'Patio',
  'Counter',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Produce',
  'Dairy',
  'Beverage',
  'Bakery',
  'Payroll',
  'Rent',
  'Utilities',
  'Packaging',
  'Maintenance',
  'Marketing',
  'Other',
];

export const DEFAULT_SETTINGS: RestaurantSettings = {
  restaurantName: 'Greenleaf Bistro',
  currencySymbol: 'रू ',
  taxLabel: 'VAT',
  taxRate: 0.13,
  address: 'Jhamsikhel, Lalitpur-3, Nepal',
  hours: 'Daily 7:30 AM – 9:30 PM',
  phone: '+977 01-5528410',
  email: 'hello@greenleafbistro.com.np',
  taxId: '601234567',
  receiptFooter: 'धन्यवाद! Thank you for dining with us. Please keep this invoice for your records.',
  loyaltyPointsPerUnit: 0.05,
  invoicePrefix: 'INV-',
  poPrefix: 'PO-',
  countryPreset: 'NP',
  currencyFormat: 'nepali',
  taxRegMode: 'vat',
  taxInclusive: true,
  allowAbbreviatedInvoice: true,
  serviceChargeEnabled: false,
  serviceChargeRate: 0,
  showBsDates: true,
  fiscalYear: '2083/84',
  voiceLang: 'en-US',
  fonepayQrData: 'FONEPAY:GREENLEAF-BISTRO:601234567',
  fonepayLabel: 'Greenleaf Bistro Pvt. Ltd.',
  esewaId: '9851000000',
  khaltiId: '9851000000',
  bankAccountInfo: 'Nabil Bank · A/C 0101017500123',
  foodmanduCommissionPct: 20,
  pathaoCommissionPct: 18,
  uiLang: 'en',
  managerPin: '1234',
  pinRequireDiscount: true,
  pinRequireVoid: true,
  loyaltyPointValue: 1,
  loyaltyEnabled: true,
  propertyMode: 'both',
  checkInTime: '14:00',
  checkOutTime: '12:00',
};

export const DEFAULT_FRONTPAGE: FrontpageConfig = {
  bannerEnabled: true,
  bannerText: 'Morning Bakehouse Drop: Use code MORNING10 for 10% off orders above $10.',
  heroEyebrow: 'Seasonal kitchen · Daily bakehouse · Live menu',
  heroTitle: 'Fresh plates, espresso, and effortless ordering.',
  heroSubtitle: 'Customize every dish or drink with milk choices and add-ons, order for pickup or delivery, or reserve a sunlit table in seconds.',
  heroPrimaryCta: 'Browse Menu',
  heroSecondaryCta: 'Reserve a Table',
  heroImageUrl: '/src/assets/images/hero_bistro_table_1797939145036.jpg',
  promoHighlight: 'MORNING10 (10% off)',
  menuTitle: "Today's Menu",
  menuSubtitle: 'Tap Customize to choose sizes, milk alternatives, and fresh add-ons synced live from Excel.',
  showStockBadge: true,
  showReserveButton: true,
  showCustomizeButton: true,
  storyEnabled: true,
  storyTitle: 'Crafted from local farms, synced straight to our kitchen.',
  storyBody: 'Every morning our bakers pull laminated croissants and sourdough loaves straight from the hearth while our kitchen prepares seasonal grain bowls and cold-pressed tonics using ingredients from trusted regional farms.',
  contactPhone: '(555) 204-8820',
  contactEmail: 'hello@greenleafbistro.com',
  instagramHandle: '@greenleafbistro',
  footerNote: '© Greenleaf Bistro. Freshly made daily.',
};

export const CUSTOMER_SEGMENTS: CustomerSegment[] = ['Regular', 'VIP', 'Corporate', 'Wholesale'];
export const PAYMENT_TERMS_LIST: SupplierPaymentTerms[] = ['COD', 'Net 7', 'Net 15', 'Net 30'];

export const TAX_RATE = 0.085;
export const ADMIN_EMAIL = 'sahadev38@gmail.com';

// ============================================================
// Hotel PMS Module Types (Nepal-First Hospitality Suite)
// ============================================================

export type MealPlan = 'EP' | 'CP' | 'MAP' | 'AP';

export type RoomStatus = 'clean' | 'dirty' | 'inspected' | 'occupied' | 'ooo' | 'oos';

export type BookingSource =
  | 'direct'
  | 'walk_in'
  | 'phone'
  | 'booking_com'
  | 'agoda'
  | 'makemytrip'
  | 'expedia'
  | 'travel_agent'
  | 'corporate';

export type ReservationStatus =
  | 'confirmed'
  | 'checked_in'
  | 'checked_out'
  | 'cancelled'
  | 'no_show';

export type IdDocType = 'Citizenship' | 'NID' | 'Passport' | 'Driving License' | 'SAARC ID';

export type FolioBucket = 'guest_extras' | 'master_agency';

export type FolioCategory =
  | 'room_rent'
  | 'meal_plan'
  | 'pos_fb'
  | 'room_service'
  | 'minibar'
  | 'laundry'
  | 'spa'
  | 'transport'
  | 'extra_bed'
  | 'banquet'
  | 'misc'
  | 'advance_deposit'
  | 'payment'
  | 'discount';

export interface RoomType {
  id: string;
  code: string;
  name: string;
  nameNp?: string;
  baseRateNpr: number;
  extraBedRate: number;
  maxAdults: number;
  maxChildren: number;
  cpAddon: number;
  mapAddon: number;
  apAddon: number;
  amenities: string;
  updatedAt?: Date | null;
}

export interface HotelRoom {
  id: string;
  roomNumber: string;
  floor: number;
  wing: string;
  roomTypeId: string;
  status: RoomStatus;
  activeReservationId?: string;
  assignedStaffName?: string;
  maintenanceNote?: string;
  updatedAt?: Date | null;
}

export interface HotelReservation {
  id: string;
  reservationNo: string;
  roomId: string;
  roomNumber: string;
  roomTypeId: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  guestPan?: string;
  nationality: string;
  isForeign: boolean;
  source: BookingSource;
  externalRef?: string;
  commissionPct: number;
  checkInDate: string;
  checkOutDate: string;
  checkInBs?: string;
  checkOutBs?: string;
  nights: number;
  adults: number;
  children: number;
  extraBeds: number;
  mealPlan: MealPlan;
  nightlyRateNpr: number;
  advancePaid: number;
  status: ReservationStatus;
  groupName?: string;
  agencyCustomerId?: string;
  currency: 'NPR' | 'USD' | 'EUR' | 'INR' | 'GBP';
  exchangeRate: number;
  notes?: string;
  invoiceNo?: string;
  checkedInAt?: Date | null;
  checkedOutAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface GuestKycRecord {
  id: string;
  reservationId: string;
  roomNumber: string;
  fullName: string;
  phone: string;
  nationality: string;
  isForeign: boolean;
  idType: IdDocType;
  idNumber: string;
  visaNumber?: string;
  visaExpiry?: string;
  entryPort?: string;
  comingFrom?: string;
  goingTo?: string;
  purpose: 'Tourism' | 'Trekking' | 'Business' | 'Pilgrimage' | 'Family' | 'Other';
  vehicleNo?: string;
  checkInDate: string;
  checkInBs?: string;
  checkOutDate: string;
  createdAt: Date;
}

export interface FolioItem {
  id: string;
  reservationId: string;
  roomNumber: string;
  folioBucket: FolioBucket;
  category: FolioCategory;
  description: string;
  qty: number;
  unitPrice: number;
  amountNpr: number;
  posOrderId?: string;
  paymentMethod?: PaymentMethod;
  nightAuditDate?: string;
  postedBy: string;
  voided?: boolean;
  voidReason?: string;
  bsDate: string;
  adDate: string;
  createdAt: Date;
}

export interface HousekeepingLog {
  id: string;
  roomId: string;
  roomNumber: string;
  previousStatus: RoomStatus;
  newStatus: RoomStatus;
  staffName: string;
  note?: string;
  createdAt: Date;
}

export interface LostFoundItem {
  id: string;
  roomNumber: string;
  itemDescription: string;
  foundBy: string;
  status: 'stored' | 'returned' | 'disposed';
  claimedBy?: string;
  foundDate: string;
  createdAt: Date;
}

export interface NightAuditRecord {
  id: string;
  businessDateAd: string;
  businessDateBs: string;
  fiscalYear: string;
  totalRooms: number;
  occupiedRooms: number;
  occupancyPct: number;
  roomRevenue: number;
  fbRevenue: number;
  otherRevenue: number;
  totalRevenue: number;
  adr: number;
  revpar: number;
  breakfastPax: number;
  lunchPax: number;
  dinnerPax: number;
  chargesPostedCount: number;
  closedBy: string;
  notes?: string;
  createdAt: Date;
}

export interface BanquetBooking {
  id: string;
  bookingNo: string;
  hallName: string;
  eventTitle: string;
  clientName: string;
  clientPhone: string;
  clientPan?: string;
  eventDateAd: string;
  eventDateBs: string;
  slot: 'morning' | 'evening' | 'full_day';
  pax: number;
  plateRate: number;
  hallHireFee: number;
  avCharges: number;
  advancePaid: number;
  totalAmount: number;
  status: 'inquiry' | 'confirmed' | 'completed' | 'cancelled';
  notes?: string;
  createdAt: Date;
}

export interface FxRate {
  code: 'USD' | 'EUR' | 'INR' | 'GBP';
  name: string;
  rateToNpr: number;
  updatedAt?: Date | null;
}

export interface PublicRoomType {
  id: string;
  code: string;
  name: string;
  nameNp?: string;
  baseRateNpr: number;
  extraBedRate: number;
  maxAdults: number;
  maxChildren: number;
  cpAddon: number;
  mapAddon: number;
  apAddon: number;
  amenities: string;
  totalUnits: number;
  availableNow: number;
  updatedAt?: Date | null;
}

export interface RoomBookingRequest {
  id: string;
  guestName: string;
  guestPhone: string;
  guestEmail?: string;
  roomTypeId: string;
  roomTypeName: string;
  checkInDate: string;
  checkOutDate: string;
  nights: number;
  adults: number;
  children: number;
  mealPlan: MealPlan;
  estimatedTotalNpr: number;
  advancePaymentMethod?: 'fonepay' | 'esewa';
  advancePaymentRef?: string;
  advanceAmount?: number;
  notes?: string;
  status: 'pending' | 'confirmed' | 'declined';
  assignedReservationId?: string;
  createdAt: Date;
}
