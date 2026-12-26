import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onAuthStateChanged,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type User,
} from '../firebase';
import { apiSubmitOrder, getApiToken, isApiEnabled } from '../api/client';
import {
  auth,
  cleanUsernameInput,
  createStaffAuthAccount,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  signInWithGoogle,
  signInWithUsernamePassword,
  signOutUser,
  testConnection,
  toDateValue,
  usernameFromEmail,
} from '../firebase';
import {
  ADMIN_EMAIL,
  DEFAULT_FRONTPAGE,
  DEFAULT_SETTINGS,
  type AuditLogEntry,
  type BranchRecord,
  type CouponCode,
  type CreditNoteRecord,
  type CustomerRecord,
  type DeliveryChannel,
  type DiningTable,
  type ExpenseEntry,
  type FrontpageConfig,
  type FulfillmentType,
  type InventoryItem,
  type InvoiceType,
  type KhataLedgerEntry,
  type MenuItem,
  type LoyaltyCardPublic,
  type LoyaltyTierId,
  type ModifierOption,
  type OrderLineItem,
  type OrderRecord,
  type OrderSource,
  type OrderStatus,
  type PaymentMethod,
  type PurchaseOrder,
  type RecipeMapping,
  type ReprintAuditEntry,
  type RestaurantSettings,
  type ShiftCloseRecord,
  type StaffAdvanceEntry,
  type StaffAlert,
  type StaffAlertType,
  type StaffAttendanceEntry,
  type StaffMemberRecord,
  type StaffRole,
  type StockTransferRecord,
  type Supplier,
  type TableReservation,
  type TableStatus,
  type TableZone,
  type VoiceLogEntry,
  type WastageLogEntry,
} from '../types';
import {
  computeEarnedPoints,
  firstNameOnly,
  getLoyaltyTier,
  normalizePhoneKey,
} from '../utils/loyalty';
import {
  enqueueOfflineOrder,
  loadOfflineQueue,
  removeOfflineOrder,
} from '../utils/offlineQueue';
import {
  DEFAULT_MENU_IMAGE_BY_SKU,
  STARTER_COUPONS,
  STARTER_CUSTOMERS,
  STARTER_EXPENSES,
  STARTER_INVENTORY,
  STARTER_MENU,
  STARTER_MODIFIERS,
  STARTER_ORDERS,
  STARTER_PURCHASES,
  STARTER_RECIPES,
  STARTER_RESERVATIONS,
  STARTER_SUPPLIERS,
  STARTER_TABLES,
} from '../data/starterWorkbook';
import { showBrowserNotification, voiceEngine } from '../utils/voiceEngine';
import {
  adToBs,
  buildAggregatorBreakdown,
  buildCreditNoteNo,
  buildFiscalInvoiceNo,
  computeNepalTotals,
  formatNepaliNumber,
  getBsFiscalYear,
  NEPAL_FISCAL_LIMITS,
} from '../utils/nepal';
import type { ImportedWorkbookPreview } from '../utils/excelEngine';

interface PlaceOrderInput {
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
  discount?: number;
  tip?: number;
  invoiceType?: InvoiceType;
  paymentMethod?: PaymentMethod;
  markPaid?: boolean;
  cashPaid?: number;
  cardPaid?: number;
  digitalPaid?: number;
  walletRef?: string;
  branchId?: string;
  loyaltyPointsRedeemed?: number;
  loyaltyRewardTierId?: string;
  loyaltyDiscount?: number;
  loyaltyTier?: LoyaltyTierId;
  roomNumber?: string;
  hotelReservationId?: string;
}

interface ToastMessage {
  id: string;
  text: string;
  tone: 'emerald' | 'amber' | 'crimson';
}

interface RestaurantContextValue {
  user: User | null;
  authReady: boolean;
  authChecking: boolean;
  isStaffAuthorized: boolean;
  isAdmin: boolean;
  staffRole: StaffRole | null;
  cloudConnected: boolean;
  cloudMenuLoaded: boolean;
  usingPreviewCatalog: boolean;
  workbookInitialized: boolean;

  settings: RestaurantSettings;
  frontpage: FrontpageConfig;
  menu: MenuItem[];
  modifiers: ModifierOption[];
  recipes: RecipeMapping[];
  tables: DiningTable[];
  orders: OrderRecord[];
  inventory: InventoryItem[];
  expenses: ExpenseEntry[];
  shifts: ShiftCloseRecord[];
  coupons: CouponCode[];
  suppliers: Supplier[];
  purchases: PurchaseOrder[];
  customers: CustomerRecord[];
  creditNotes: CreditNoteRecord[];
  khataLedger: KhataLedgerEntry[];
  staffAccounts: StaffMemberRecord[];
  staffInvites: StaffMemberRecord[];
  isBootstrappedOwner: boolean;
  reservations: TableReservation[];
  alerts: StaffAlert[];
  wastageLogs: WastageLogEntry[];
  auditLogs: AuditLogEntry[];
  staffAttendance: StaffAttendanceEntry[];
  staffAdvances: StaffAdvanceEntry[];
  branches: BranchRecord[];
  stockTransfers: StockTransferRecord[];
  activeBranchId: string;
  setActiveBranchId: (id: string) => void;
  offlineQueueCount: number;
  flushOfflineQueue: () => Promise<number>;
  voiceLogs: VoiceLogEntry[];
  voiceEnabled: boolean;
  voiceRate: number;
  voiceURI: string;
  browserAlertsEnabled: boolean;
  toasts: ToastMessage[];

  formatMoney: (value: number) => string;
  evaluateCoupon: (code: string, subtotal: number) => { coupon: CouponCode | null; discount: number; error?: string };

  signIn: () => Promise<{ ok: boolean; error?: string; code?: string }>;
  signInWithPassword: (username: string, password: string) => Promise<{ ok: boolean; error?: string; code?: string }>;
  signOut: () => Promise<void>;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;

  toggleVoice: (enabled: boolean) => void;
  setVoiceRate: (rate: number) => void;
  setVoiceURI: (uri: string) => void;
  speakTest: (text?: string) => void;
  setBrowserAlertsEnabled: (enabled: boolean) => void;

  seedStarterWorkbook: () => Promise<void>;
  applyImportedWorkbook: (preview: ImportedWorkbookPreview) => Promise<void>;

  saveSettings: (next: RestaurantSettings) => Promise<void>;
  saveFrontpage: (next: FrontpageConfig) => Promise<void>;
  saveSupplier: (sup: Supplier) => Promise<void>;
  deleteSupplier: (id: string) => Promise<void>;
  savePurchaseOrder: (po: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Promise<void>;
  receivePurchaseOrder: (po: PurchaseOrder, postExpense?: boolean) => Promise<void>;
  recordPurchasePayment: (po: PurchaseOrder, amount: number, method: 'cash' | 'card' | 'bank') => Promise<void>;
  cancelPurchaseOrder: (po: PurchaseOrder) => Promise<void>;
  deletePurchaseOrder: (id: string) => Promise<void>;
  saveCustomer: (cus: Omit<CustomerRecord, 'id'> & { id?: string }) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  lookupLoyaltyCard: (phone: string) => Promise<LoyaltyCardPublic | null>;
  createStaffUserAccount: (input: {
    username: string;
    displayName: string;
    password: string;
    role: StaffRole;
  }) => Promise<{ ok: boolean; error?: string; code?: string }>;
  updateStaffAccount: (member: StaffMemberRecord) => Promise<void>;
  deleteStaffAccount: (uid: string) => Promise<void>;
  saveStaffInvite: (member: { email: string; displayName: string; role: StaffRole; active: boolean }) => Promise<void>;
  deleteStaffInvite: (emailKey: string) => Promise<void>;
  saveMenuItem: (item: MenuItem) => Promise<void>;
  deleteMenuItem: (id: string) => Promise<void>;
  saveModifier: (mod: ModifierOption) => Promise<void>;
  deleteModifier: (id: string) => Promise<void>;
  saveRecipe: (rcp: RecipeMapping) => Promise<void>;
  deleteRecipe: (id: string) => Promise<void>;
  saveInventoryItem: (item: InventoryItem) => Promise<void>;
  deleteInventoryItem: (id: string) => Promise<void>;
  saveExpense: (exp: Omit<ExpenseEntry, 'id'> & { id?: string }) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;
  saveShiftClose: (shift: Omit<ShiftCloseRecord, 'id' | 'closedAt'>) => Promise<void>;
  saveCoupon: (coupon: CouponCode) => Promise<void>;
  deleteCoupon: (id: string) => Promise<void>;
  saveTable: (table: DiningTable) => Promise<void>;
  deleteTable: (id: string) => Promise<void>;

  submitReservation: (input: {
    guestName: string;
    guestPhone?: string;
    partySize: number;
    date: string;
    time: string;
    zone: TableZone | 'Any';
    notes?: string;
  }) => Promise<void>;
  updateReservationStatus: (res: TableReservation, status: TableReservation['status']) => Promise<void>;
  deleteReservation: (id: string) => Promise<void>;

  placeOrder: (input: PlaceOrderInput) => Promise<{
    orderId: string;
    orderNumber: number;
    fiscalInvoiceNo?: string;
    kotNumber?: number;
    botNumber?: number;
  }>;
  advanceOrderStatus: (order: OrderRecord, status: OrderStatus) => Promise<void>;
  settleOrderPayment: (
    order: OrderRecord,
    method: PaymentMethod,
    opts?: {
      discount?: number;
      tip?: number;
      cashPaid?: number;
      cardPaid?: number;
      digitalPaid?: number;
      walletRef?: string;
      customerId?: string;
      customerPan?: string;
      invoiceType?: InvoiceType;
    }
  ) => Promise<void>;
  recordInvoiceReprint: (order: OrderRecord) => Promise<number>;
  issueCreditNote: (input: { order: OrderRecord; reason: string }) => Promise<CreditNoteRecord | null>;
  recordKhataPayment: (input: {
    customer: CustomerRecord;
    amount: number;
    method: KhataLedgerEntry['method'];
    reference?: string;
    notes?: string;
  }) => Promise<void>;
  updateTableStatus: (table: DiningTable, status: TableStatus, activeOrderId?: string) => Promise<void>;

  sendTableRequest: (tableNumber: number, type: 'waiter_call' | 'bill_request') => Promise<void>;
  sendRoomRequest: (roomNumber: string, type: 'housekeeping_request' | 'room_service', note?: string) => Promise<void>;
  acknowledgeAlert: (alert: StaffAlert) => Promise<void>;
  acknowledgeAllAlerts: () => Promise<void>;
  deleteAlert: (alertId: string) => Promise<void>;

  logAuditEvent: (action: string, details: string) => Promise<void>;
  saveWastageLog: (entry: Omit<WastageLogEntry, 'id' | 'createdAt' | 'loggedBy' | 'bsDate' | 'adDate'>) => Promise<void>;
  saveAttendance: (entry: Omit<StaffAttendanceEntry, 'id' | 'createdAt' | 'bsDate'> & { id?: string }) => Promise<void>;
  saveStaffAdvance: (entry: Omit<StaffAdvanceEntry, 'id' | 'createdAt' | 'bsDate' | 'recordedBy'>) => Promise<void>;
  saveBranch: (branch: Omit<BranchRecord, 'id' | 'createdAt'> & { id?: string }) => Promise<void>;
  deleteBranch: (id: string) => Promise<void>;
  saveStockTransfer: (entry: Omit<StockTransferRecord, 'id' | 'createdAt' | 'bsDate' | 'adDate' | 'transferredBy'>) => Promise<void>;
  saveTablePosition: (table: DiningTable, floorX: number, floorY: number) => Promise<void>;
  transferTableOrder: (fromTable: DiningTable, toTable: DiningTable) => Promise<void>;
  mergeTableOrders: (sourceTable: DiningTable, targetTable: DiningTable) => Promise<void>;
  splitOrderByItems: (order: OrderRecord, selectedIndices: number[], newTableNumber?: number) => Promise<OrderRecord | null>;
}

const RestaurantContext = createContext<RestaurantContextValue | null>(null);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).toUpperCase().slice(2, 8);
  return `${prefix}_${Date.now().toString(36).toUpperCase()}_${rand}`;
}

function summarizeOrderSpeech(order: OrderRecord, lang: 'en-US' | 'ne-NP' = 'en-US'): string {
  const itemSummary = order.items
    .slice(0, 3)
    .map((i) => `${i.qty} ${i.name}`)
    .join(', ');
  const more = order.items.length > 3 ? ` and ${order.items.length - 3} more items` : '';
  if (lang === 'ne-NP') {
    if (order.source === 'table_qr' && order.tableNumber) {
      return `Table ${order.tableNumber} ko naya order ${order.orderNumber} aayo: ${itemSummary}.`;
    }
    if (order.deliveryChannel === 'foodmandu' || order.deliveryChannel === 'pathao') {
      return `${order.deliveryChannel} ko naya order ${order.orderNumber} aayo: ${itemSummary}.`;
    }
    return `Naya order ${order.orderNumber} kitchen ma gayo: ${itemSummary}.`;
  }
  if (order.source === 'table_qr' && order.tableNumber) {
    return `New table order ${order.orderNumber} for Table ${order.tableNumber}: ${itemSummary}${more}.`;
  }
  if (order.deliveryChannel === 'foodmandu' || order.deliveryChannel === 'pathao') {
    return `New ${order.deliveryChannel} order ${order.orderNumber}: ${itemSummary}${more}.`;
  }
  if (order.source === 'storefront') {
    return `New online ${order.fulfillment} order ${order.orderNumber}: ${itemSummary}${more}.`;
  }
  return `New order ${order.orderNumber} sent to kitchen: ${itemSummary}${more}.`;
}

export function RestaurantProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authChecking, setAuthChecking] = useState(false);
  const [isStaffDoc, setIsStaffDoc] = useState(false);
  const [staffRoleDoc, setStaffRoleDoc] = useState<StaffRole | null>(null);
  const [isAdminDoc, setIsAdminDoc] = useState(false);
  const [cloudConnected, setCloudConnected] = useState(true);

  const [cloudSettings, setCloudSettings] = useState<RestaurantSettings | null>(null);
  const [cloudFrontpage, setCloudFrontpage] = useState<FrontpageConfig | null>(null);
  const [cloudMenu, setCloudMenu] = useState<MenuItem[]>([]);
  const [cloudMenuLoaded, setCloudMenuLoaded] = useState(false);
  const [cloudModifiers, setCloudModifiers] = useState<ModifierOption[]>([]);
  const [cloudRecipes, setCloudRecipes] = useState<RecipeMapping[]>([]);
  const [cloudTables, setCloudTables] = useState<DiningTable[]>([]);
  const [cloudOrders, setCloudOrders] = useState<OrderRecord[]>([]);
  const [cloudInventory, setCloudInventory] = useState<InventoryItem[]>([]);
  const [cloudExpenses, setCloudExpenses] = useState<ExpenseEntry[]>([]);
  const [cloudShifts, setCloudShifts] = useState<ShiftCloseRecord[]>([]);
  const [cloudCoupons, setCloudCoupons] = useState<CouponCode[]>([]);
  const [cloudSuppliers, setCloudSuppliers] = useState<Supplier[]>([]);
  const [cloudPurchases, setCloudPurchases] = useState<PurchaseOrder[]>([]);
  const [cloudCustomers, setCloudCustomers] = useState<CustomerRecord[]>([]);
  const [cloudCreditNotes, setCloudCreditNotes] = useState<CreditNoteRecord[]>([]);
  const [cloudKhataLedger, setCloudKhataLedger] = useState<KhataLedgerEntry[]>([]);
  const [cloudStaffAccounts, setCloudStaffAccounts] = useState<StaffMemberRecord[]>([]);
  const [cloudStaffInvites, setCloudStaffInvites] = useState<StaffMemberRecord[]>([]);
  const [cloudReservations, setCloudReservations] = useState<TableReservation[]>([]);
  const [cloudAlerts, setCloudAlerts] = useState<StaffAlert[]>([]);
  const [cloudWastageLogs, setCloudWastageLogs] = useState<WastageLogEntry[]>([]);
  const [cloudAuditLogs, setCloudAuditLogs] = useState<AuditLogEntry[]>([]);
  const [cloudAttendance, setCloudAttendance] = useState<StaffAttendanceEntry[]>([]);
  const [cloudAdvances, setCloudAdvances] = useState<StaffAdvanceEntry[]>([]);
  const [cloudBranches, setCloudBranches] = useState<BranchRecord[]>([]);
  const [cloudStockTransfers, setCloudStockTransfers] = useState<StockTransferRecord[]>([]);
  const [workbookInitialized, setWorkbookInitialized] = useState(false);

  // Local preview state for guest exploration / pre-seed use
  const [localSettings, setLocalSettings] = useState<RestaurantSettings>(DEFAULT_SETTINGS);
  const [localFrontpage, setLocalFrontpage] = useState<FrontpageConfig>(DEFAULT_FRONTPAGE);
  const [localMenu, setLocalMenu] = useState<MenuItem[]>(STARTER_MENU);
  const [localModifiers, setLocalModifiers] = useState<ModifierOption[]>(STARTER_MODIFIERS);
  const [localRecipes, setLocalRecipes] = useState<RecipeMapping[]>(STARTER_RECIPES);
  const [localTables, setLocalTables] = useState<DiningTable[]>(STARTER_TABLES);
  const [localOrders, setLocalOrders] = useState<OrderRecord[]>(STARTER_ORDERS);
  const [localInventory, setLocalInventory] = useState<InventoryItem[]>(STARTER_INVENTORY);
  const [localExpenses, setLocalExpenses] = useState<ExpenseEntry[]>(STARTER_EXPENSES);
  const [localShifts, setLocalShifts] = useState<ShiftCloseRecord[]>([]);
  const [localCoupons, setLocalCoupons] = useState<CouponCode[]>(STARTER_COUPONS);
  const [localSuppliers, setLocalSuppliers] = useState<Supplier[]>(STARTER_SUPPLIERS);
  const [localPurchases, setLocalPurchases] = useState<PurchaseOrder[]>(STARTER_PURCHASES);
  const [localCustomers, setLocalCustomers] = useState<CustomerRecord[]>(STARTER_CUSTOMERS);
  const [localCreditNotes, setLocalCreditNotes] = useState<CreditNoteRecord[]>([]);
  const [localKhataLedger, setLocalKhataLedger] = useState<KhataLedgerEntry[]>([]);
  const [localStaffInvites, setLocalStaffInvites] = useState<StaffMemberRecord[]>([]);
  const [localReservations, setLocalReservations] = useState<TableReservation[]>(STARTER_RESERVATIONS);
  const [localAlerts, setLocalAlerts] = useState<StaffAlert[]>([]);
  const [localWastageLogs, setLocalWastageLogs] = useState<WastageLogEntry[]>([]);
  const [localAuditLogs, setLocalAuditLogs] = useState<AuditLogEntry[]>([]);
  const [localAttendance, setLocalAttendance] = useState<StaffAttendanceEntry[]>([]);
  const [localAdvances, setLocalAdvances] = useState<StaffAdvanceEntry[]>([]);
  const [localBranches, setLocalBranches] = useState<BranchRecord[]>([
    { id: 'BR_MAIN', code: 'JHM', name: 'Jhamsikhel Flagship', address: 'Jhamsikhel, Lalitpur', phone: '9801000001', active: true },
    { id: 'BR_LAZ', code: 'LAZ', name: 'Lazimpat Express', address: 'Lazimpat, Kathmandu', phone: '9801000002', active: true },
    { id: 'BR_PKR', code: 'PKR', name: 'Lakeside Pokhara', address: 'Lakeside-6, Pokhara', phone: '9801000003', active: true },
  ]);
  const [localStockTransfers, setLocalStockTransfers] = useState<StockTransferRecord[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string>('all');
  const [offlineQueueCount, setOfflineQueueCount] = useState<number>(() => loadOfflineQueue().length);

  const [voiceLogs, setVoiceLogs] = useState<VoiceLogEntry[]>([]);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [voiceRate, setVoiceRateState] = useState(1.0);
  const [voiceURI, setVoiceURIState] = useState('');
  const [browserAlertsEnabled, setBrowserAlertsEnabled] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const seenAlertIdsRef = useRef<Set<string>>(new Set());
  const alertsHydratedRef = useRef(false);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'emerald') => {
    const id = makeId('TST');
    setToasts((prev) => [{ id, text, tone }, ...prev.slice(0, 3)]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    voiceEngine.setLogger((entry) => {
      setVoiceLogs((prev) => [entry, ...prev.slice(0, 29)]);
    });
  }, []);

  useEffect(() => {
    void testConnection().then((ok) => setCloudConnected(ok));
  }, []);

  // Surface localStorage write failures (quota full / private mode) instead of losing data silently.
  useEffect(() => {
    const onStorageError = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      notify(detail || 'Local storage write failed.', 'crimson');
    };
    window.addEventListener('greenleaf:storage-error', onStorageError);
    return () => window.removeEventListener('greenleaf:storage-error', onStorageError);
  }, [notify]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setAuthChecking(true);
        const emailLower = (nextUser.email || '').toLowerCase();
        try {
          const [staffRes, adminRes, inviteRes] = await Promise.allSettled([
            getDoc(doc(db, 'staff', nextUser.uid)),
            getDoc(doc(db, 'admins', nextUser.uid)),
            nextUser.emailVerified && emailLower
              ? getDoc(doc(db, 'staffInvites', emailLower))
              : Promise.resolve(null),
          ]);
          const staffSnap = staffRes.status === 'fulfilled' ? staffRes.value : null;
          const adminSnap = adminRes.status === 'fulfilled' ? adminRes.value : null;
          const inviteSnap = inviteRes.status === 'fulfilled' ? inviteRes.value : null;

          const staffActive = Boolean(staffSnap?.exists() && staffSnap.data().active === true);
          const inviteActive = Boolean(
            nextUser.emailVerified && inviteSnap && inviteSnap.exists() && inviteSnap.data()?.active === true
          );
          const resolvedRole: StaffRole | null = staffActive && staffSnap
            ? ((staffSnap.data()?.role as StaffRole) ?? null)
            : inviteActive && inviteSnap?.exists()
              ? ((inviteSnap.data()?.role as StaffRole) ?? null)
              : null;
          setIsStaffDoc(staffActive || inviteActive);
          setStaffRoleDoc(resolvedRole);
          setIsAdminDoc(Boolean(adminSnap?.exists()));
        } catch (err) {
          console.error('Staff authorization check failed:', err);
          setIsStaffDoc(false);
          setStaffRoleDoc(null);
          setIsAdminDoc(false);
        } finally {
          setAuthChecking(false);
        }
      } else {
        setIsStaffDoc(false);
        setStaffRoleDoc(null);
        setIsAdminDoc(false);
        setAuthChecking(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isBootstrappedOwner = useMemo(() => {
    const email = (user?.email || '').trim().toLowerCase();
    return Boolean(user?.emailVerified && email === ADMIN_EMAIL.toLowerCase());
  }, [user]);

  const isAdmin = useMemo(() => {
    if (!user) return false;
    return isBootstrappedOwner || isAdminDoc || staffRoleDoc === 'admin';
  }, [user, isBootstrappedOwner, isAdminDoc, staffRoleDoc]);

  const isStaffAuthorized = isAdmin || isStaffDoc;
  const staffRole: StaffRole | null = isAdmin ? 'admin' : staffRoleDoc;

  // Public listeners: menu, modifiers, coupons, tables, settings, frontpage
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'bistro'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setCloudSettings({
            ...DEFAULT_SETTINGS,
            restaurantName: String(d.restaurantName ?? DEFAULT_SETTINGS.restaurantName),
            currencySymbol: String(d.currencySymbol || DEFAULT_SETTINGS.currencySymbol),
            taxLabel: String(d.taxLabel ?? DEFAULT_SETTINGS.taxLabel),
            taxRate: Number(d.taxRate ?? DEFAULT_SETTINGS.taxRate),
            address: String(d.address ?? DEFAULT_SETTINGS.address),
            hours: String(d.hours ?? DEFAULT_SETTINGS.hours),
            phone: String(d.phone ?? DEFAULT_SETTINGS.phone ?? ''),
            email: String(d.email ?? DEFAULT_SETTINGS.email ?? ''),
            taxId: String(d.taxId ?? DEFAULT_SETTINGS.taxId ?? ''),
            receiptFooter: String(d.receiptFooter ?? DEFAULT_SETTINGS.receiptFooter ?? ''),
            loyaltyPointsPerUnit: Number(d.loyaltyPointsPerUnit ?? DEFAULT_SETTINGS.loyaltyPointsPerUnit ?? 0.05),
            invoicePrefix: String(d.invoicePrefix ?? DEFAULT_SETTINGS.invoicePrefix ?? 'INV-'),
            poPrefix: String(d.poPrefix ?? DEFAULT_SETTINGS.poPrefix ?? 'PO-'),
            countryPreset: d.countryPreset === 'CUSTOM' ? 'CUSTOM' : 'NP',
            currencyFormat: d.currencyFormat === 'western' ? 'western' : 'nepali',
            taxRegMode: d.taxRegMode === 'pan' ? 'pan' : 'vat',
            taxInclusive: d.taxInclusive !== undefined ? Boolean(d.taxInclusive) : true,
            allowAbbreviatedInvoice: d.allowAbbreviatedInvoice !== undefined ? Boolean(d.allowAbbreviatedInvoice) : true,
            serviceChargeEnabled: Boolean(d.serviceChargeEnabled ?? false),
            serviceChargeRate: Number(d.serviceChargeRate ?? 0),
            showBsDates: d.showBsDates !== undefined ? Boolean(d.showBsDates) : true,
            fiscalYear: String(d.fiscalYear ?? getBsFiscalYear()),
            voiceLang: d.voiceLang === 'ne-NP' ? 'ne-NP' : 'en-US',
            fonepayQrData: String(d.fonepayQrData ?? DEFAULT_SETTINGS.fonepayQrData ?? ''),
            fonepayLabel: String(d.fonepayLabel ?? DEFAULT_SETTINGS.fonepayLabel ?? ''),
            esewaId: String(d.esewaId ?? DEFAULT_SETTINGS.esewaId ?? ''),
            khaltiId: String(d.khaltiId ?? DEFAULT_SETTINGS.khaltiId ?? ''),
            bankAccountInfo: String(d.bankAccountInfo ?? DEFAULT_SETTINGS.bankAccountInfo ?? ''),
            foodmanduCommissionPct: Number(d.foodmanduCommissionPct ?? 20),
            pathaoCommissionPct: Number(d.pathaoCommissionPct ?? 18),
            uiLang: d.uiLang === 'ne' ? 'ne' : 'en',
            managerPin: String(d.managerPin ?? DEFAULT_SETTINGS.managerPin ?? '1234'),
            pinRequireDiscount: d.pinRequireDiscount !== undefined ? Boolean(d.pinRequireDiscount) : true,
            pinRequireVoid: d.pinRequireVoid !== undefined ? Boolean(d.pinRequireVoid) : true,
            loyaltyPointValue: Number(d.loyaltyPointValue ?? DEFAULT_SETTINGS.loyaltyPointValue ?? 1),
            loyaltyEnabled: d.loyaltyEnabled !== false,
            wifiSsid: String(d.wifiSsid ?? ''),
            wifiPassword: String(d.wifiPassword ?? ''),
            wifiEncryption:
              d.wifiEncryption === 'WEP' || d.wifiEncryption === 'nopass' ? d.wifiEncryption : 'WPA',
            feedbackUrl: String(d.feedbackUrl ?? ''),
            propertyMode:
              d.propertyMode === 'restaurant' || d.propertyMode === 'hotel' ? d.propertyMode : 'both',
            checkInTime: String(d.checkInTime ?? '14:00'),
            checkOutTime: String(d.checkOutTime ?? '12:00'),
            hotelBusinessDate: d.hotelBusinessDate ? String(d.hotelBusinessDate) : undefined,
          });
        }
      },
      () => undefined
    );

    const unsubFrontpage = onSnapshot(
      doc(db, 'settings', 'frontpage'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data();
          setCloudFrontpage({
            ...DEFAULT_FRONTPAGE,
            bannerEnabled: Boolean(d.bannerEnabled ?? DEFAULT_FRONTPAGE.bannerEnabled),
            bannerText: String(d.bannerText ?? DEFAULT_FRONTPAGE.bannerText),
            heroEyebrow: String(d.heroEyebrow ?? DEFAULT_FRONTPAGE.heroEyebrow),
            heroTitle: String(d.heroTitle ?? DEFAULT_FRONTPAGE.heroTitle),
            heroSubtitle: String(d.heroSubtitle ?? DEFAULT_FRONTPAGE.heroSubtitle),
            heroPrimaryCta: String(d.heroPrimaryCta ?? DEFAULT_FRONTPAGE.heroPrimaryCta),
            heroSecondaryCta: String(d.heroSecondaryCta ?? DEFAULT_FRONTPAGE.heroSecondaryCta),
            heroImageUrl: String(d.heroImageUrl ?? DEFAULT_FRONTPAGE.heroImageUrl),
            promoHighlight: String(d.promoHighlight ?? DEFAULT_FRONTPAGE.promoHighlight),
            menuTitle: String(d.menuTitle ?? DEFAULT_FRONTPAGE.menuTitle),
            menuSubtitle: String(d.menuSubtitle ?? DEFAULT_FRONTPAGE.menuSubtitle),
            showStockBadge: Boolean(d.showStockBadge ?? DEFAULT_FRONTPAGE.showStockBadge),
            showReserveButton: Boolean(d.showReserveButton ?? DEFAULT_FRONTPAGE.showReserveButton),
            showCustomizeButton: Boolean(d.showCustomizeButton ?? DEFAULT_FRONTPAGE.showCustomizeButton),
            storyEnabled: Boolean(d.storyEnabled ?? DEFAULT_FRONTPAGE.storyEnabled),
            storyTitle: String(d.storyTitle ?? DEFAULT_FRONTPAGE.storyTitle),
            storyBody: String(d.storyBody ?? DEFAULT_FRONTPAGE.storyBody),
            contactPhone: String(d.contactPhone ?? DEFAULT_FRONTPAGE.contactPhone),
            contactEmail: String(d.contactEmail ?? DEFAULT_FRONTPAGE.contactEmail),
            instagramHandle: String(d.instagramHandle ?? DEFAULT_FRONTPAGE.instagramHandle),
            footerNote: String(d.footerNote ?? DEFAULT_FRONTPAGE.footerNote),
          });
        }
      },
      () => undefined
    );

    const unsubMenu = onSnapshot(
      query(collection(db, 'menu'), limit(120)),
      (snap) => {
        const items: MenuItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            sku: String(data.sku ?? d.id),
            name: String(data.name ?? ''),
            category: data.category,
            station: data.station,
            price: Number(data.price ?? 0),
            cost: Number(data.cost ?? 0),
            stockQty: Number(data.stockQty ?? 0),
            available: Boolean(data.available),
            description: String(data.description ?? ''),
            imageUrl: String(
              data.imageUrl ||
                DEFAULT_MENU_IMAGE_BY_SKU[String(data.sku ?? d.id)] ||
                DEFAULT_MENU_IMAGE_BY_SKU[d.id] ||
                ''
            ),
            prepMinutes: Number(data.prepMinutes ?? 5),
            updatedAt: data.updatedAt ? toDateValue(data.updatedAt) : null,
          };
        });
        items.sort((a, b) => a.category.localeCompare(b.category) || a.sku.localeCompare(b.sku));
        setCloudMenu(items);
        setCloudMenuLoaded(true);
      },
      () => setCloudMenuLoaded(true)
    );

    const unsubMods = onSnapshot(
      query(collection(db, 'modifiers'), limit(120)),
      (snap) => {
        const rows: ModifierOption[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            code: String(data.code ?? d.id),
            group: String(data.group ?? 'Add-Ons'),
            name: String(data.name ?? ''),
            priceDelta: Number(data.priceDelta ?? 0),
            costDelta: Number(data.costDelta ?? 0),
            selectionType: data.selectionType === 'single' ? 'single' : 'multi',
            categories: String(data.categories ?? 'All'),
            available: Boolean(data.available),
            updatedAt: data.updatedAt ? toDateValue(data.updatedAt) : null,
          };
        });
        setCloudModifiers(rows);
      },
      () => undefined
    );

    const unsubCoupons = onSnapshot(
      query(collection(db, 'coupons'), limit(60)),
      (snap) => {
        const rows: CouponCode[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            code: String(data.code ?? d.id),
            discountType: data.discountType === 'fixed' ? 'fixed' : 'percent',
            value: Number(data.value ?? 0),
            minSubtotal: Number(data.minSubtotal ?? 0),
            active: Boolean(data.active),
            description: String(data.description ?? ''),
            updatedAt: data.updatedAt ? toDateValue(data.updatedAt) : null,
          };
        });
        setCloudCoupons(rows);
      },
      () => undefined
    );

    const unsubTables = onSnapshot(
      query(collection(db, 'tables'), limit(60)),
      (snap) => {
        const rows: DiningTable[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            number: Number(data.number ?? 0),
            label: String(data.label ?? `Table ${data.number}`),
            zone: data.zone,
            seats: Number(data.seats ?? 4),
            status: data.status,
            activeOrderId: data.activeOrderId ? String(data.activeOrderId) : undefined,
            updatedAt: data.updatedAt ? toDateValue(data.updatedAt) : null,
          };
        });
        rows.sort((a, b) => a.number - b.number);
        setCloudTables(rows);
      },
      () => undefined
    );

    return () => {
      unsubSettings();
      unsubFrontpage();
      unsubMenu();
      unsubMods();
      unsubCoupons();
      unsubTables();
    };
  }, []);

  // Staff-only real-time listeners
  useEffect(() => {
    if (!authReady || !isStaffAuthorized) {
      alertsHydratedRef.current = false;
      seenAlertIdsRef.current = new Set();
      return;
    }

    const unsubMeta = onSnapshot(
      doc(db, 'meta', 'workbook'),
      (snap) => {
        setWorkbookInitialized(snap.exists() && snap.data().initialized === true);
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'meta/workbook')
    );

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        const rows: OrderRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            orderNumber: Number(data.orderNumber ?? 0),
            source: data.source,
            fulfillment: data.fulfillment,
            deliveryChannel: (data.deliveryChannel || 'direct') as DeliveryChannel,
            tableNumber: data.tableNumber !== undefined ? Number(data.tableNumber) : undefined,
            customerId: data.customerId ? String(data.customerId) : undefined,
            customerName: data.customerName ? String(data.customerName) : undefined,
            customerPhone: data.customerPhone ? String(data.customerPhone) : undefined,
            customerPan: data.customerPan ? String(data.customerPan) : undefined,
            deliveryAddress: data.deliveryAddress ? String(data.deliveryAddress) : undefined,
            items: Array.isArray(data.items) ? data.items : [],
            notes: data.notes ? String(data.notes) : undefined,
            couponCode: data.couponCode ? String(data.couponCode) : undefined,
            subtotal: Number(data.subtotal ?? 0),
            discount: Number(data.discount ?? 0),
            serviceCharge: Number(data.serviceCharge ?? 0),
            taxableAmount: data.taxableAmount !== undefined ? Number(data.taxableAmount) : undefined,
            exemptAmount: data.exemptAmount !== undefined ? Number(data.exemptAmount) : undefined,
            tax: Number(data.tax ?? 0),
            tip: Number(data.tip ?? 0),
            total: Number(data.total ?? 0),
            cashPaid: Number(data.cashPaid ?? 0),
            cardPaid: Number(data.cardPaid ?? 0),
            digitalPaid: Number(data.digitalPaid ?? 0),
            walletRef: data.walletRef ? String(data.walletRef) : undefined,
            commissionRatePct: data.commissionRatePct !== undefined ? Number(data.commissionRatePct) : undefined,
            commissionAmount: data.commissionAmount !== undefined ? Number(data.commissionAmount) : undefined,
            commissionVat: data.commissionVat !== undefined ? Number(data.commissionVat) : undefined,
            invoiceType: (data.invoiceType || undefined) as InvoiceType | undefined,
            fiscalYear: data.fiscalYear ? String(data.fiscalYear) : undefined,
            fiscalInvoiceNo: data.fiscalInvoiceNo ? String(data.fiscalInvoiceNo) : undefined,
            bsDate: data.bsDate ? String(data.bsDate) : undefined,
            kotNumber: data.kotNumber !== undefined ? Number(data.kotNumber) : undefined,
            botNumber: data.botNumber !== undefined ? Number(data.botNumber) : undefined,
            locked: Boolean(data.locked ?? false),
            printCount: Number(data.printCount ?? 0),
            reprintAuditLog: Array.isArray(data.reprintAuditLog) ? data.reprintAuditLog : [],
            cbmsStatus: (data.cbmsStatus || 'local_ready') as OrderRecord['cbmsStatus'],
            status: data.status,
            paymentMethod: data.paymentMethod,
            paymentStatus: data.paymentStatus,
            createdAt: toDateValue(data.createdAt),
            updatedAt: toDateValue(data.updatedAt),
          };
        });
        setCloudOrders(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubInv = onSnapshot(
      query(collection(db, 'inventory'), limit(150)),
      (snap) => {
        const rows: InventoryItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            sku: String(data.sku ?? d.id),
            ingredient: String(data.ingredient ?? ''),
            category: String(data.category ?? 'Pantry'),
            unit: String(data.unit ?? 'pcs'),
            onHand: Number(data.onHand ?? 0),
            reorderLevel: Number(data.reorderLevel ?? 0),
            unitCost: Number(data.unitCost ?? 0),
            supplier: String(data.supplier ?? ''),
            updatedAt: data.updatedAt ? toDateValue(data.updatedAt) : null,
          };
        });
        rows.sort((a, b) => a.sku.localeCompare(b.sku));
        setCloudInventory(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'inventory')
    );

    const unsubRecipes = onSnapshot(
      query(collection(db, 'recipes'), limit(200)),
      (snap) => {
        setCloudRecipes(
          snap.docs.map((d) => ({
            id: d.id,
            menuSku: String(d.data().menuSku ?? ''),
            ingredientSku: String(d.data().ingredientSku ?? ''),
            qtyPerServing: Number(d.data().qtyPerServing ?? 0),
          }))
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'recipes')
    );

    const unsubExp = onSnapshot(
      query(collection(db, 'expenses'), orderBy('date', 'desc'), limit(200)),
      (snap) => {
        setCloudExpenses(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              date: String(data.date ?? ''),
              bsDate: data.bsDate ? String(data.bsDate) : undefined,
              category: data.category,
              vendor: String(data.vendor ?? ''),
              vendorPan: data.vendorPan ? String(data.vendorPan) : undefined,
              billNo: data.billNo ? String(data.billNo) : undefined,
              description: String(data.description ?? ''),
              amount: Number(data.amount ?? 0),
              taxAmount: Number(data.taxAmount ?? 0),
              exemptAmount: data.exemptAmount !== undefined ? Number(data.exemptAmount) : undefined,
              paymentMethod: data.paymentMethod,
              reference: String(data.reference ?? ''),
              createdAt: data.createdAt ? toDateValue(data.createdAt) : null,
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'expenses')
    );

    const unsubShifts = onSnapshot(
      query(collection(db, 'shifts'), orderBy('closedAt', 'desc'), limit(60)),
      (snap) => {
        setCloudShifts(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              date: String(data.date ?? ''),
              bsDate: data.bsDate ? String(data.bsDate) : undefined,
              fiscalYear: data.fiscalYear ? String(data.fiscalYear) : undefined,
              openedBy: String(data.openedBy ?? ''),
              openingFloat: Number(data.openingFloat ?? 0),
              cashSales: Number(data.cashSales ?? 0),
              cardSales: Number(data.cardSales ?? 0),
              fonepaySales: Number(data.fonepaySales ?? 0),
              esewaSales: Number(data.esewaSales ?? 0),
              khaltiSales: Number(data.khaltiSales ?? 0),
              bankSales: Number(data.bankSales ?? 0),
              khataIssued: Number(data.khataIssued ?? 0),
              khataCollected: Number(data.khataCollected ?? 0),
              onlineSales: Number(data.onlineSales ?? 0),
              cashExpenses: Number(data.cashExpenses ?? 0),
              expectedCash: Number(data.expectedCash ?? 0),
              countedCash: Number(data.countedCash ?? 0),
              variance: Number(data.variance ?? 0),
              notes: String(data.notes ?? ''),
              closedAt: toDateValue(data.closedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'shifts')
    );

    const unsubRes = onSnapshot(
      query(collection(db, 'reservations'), orderBy('createdAt', 'desc'), limit(100)),
      (snap) => {
        setCloudReservations(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              guestName: String(data.guestName ?? ''),
              guestPhone: data.guestPhone ? String(data.guestPhone) : undefined,
              partySize: Number(data.partySize ?? 2),
              date: String(data.date ?? ''),
              time: String(data.time ?? ''),
              zone: data.zone,
              notes: data.notes ? String(data.notes) : undefined,
              status: data.status,
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reservations')
    );

    const unsubAlerts = onSnapshot(
      query(collection(db, 'staffAlerts'), orderBy('createdAt', 'desc'), limit(80)),
      (snap) => {
        const rows: StaffAlert[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            type: data.type as StaffAlertType,
            tableNumber: data.tableNumber !== undefined ? Number(data.tableNumber) : undefined,
            orderNumber: data.orderNumber !== undefined ? Number(data.orderNumber) : undefined,
            message: String(data.message ?? ''),
            read: Boolean(data.read),
            acknowledgedBy: data.acknowledgedBy ? String(data.acknowledgedBy) : undefined,
            createdAt: toDateValue(data.createdAt),
          };
        });

        if (alertsHydratedRef.current) {
          for (const alert of rows) {
            if (!seenAlertIdsRef.current.has(alert.id) && !alert.read) {
              seenAlertIdsRef.current.add(alert.id);
              const kind: VoiceLogEntry['kind'] =
                alert.type === 'order_ready'
                  ? 'order_ready'
                  : alert.type === 'waiter_call'
                    ? 'waiter_call'
                    : alert.type === 'bill_request'
                      ? 'bill_request'
                      : 'new_order';
              if (alert.type !== 'low_stock') {
                voiceEngine.announce(alert.message, kind);
              }
              if (browserAlertsEnabled) {
                showBrowserNotification('Greenleaf Bistro', alert.message);
              }
            }
          }
        } else {
          rows.forEach((a) => seenAlertIdsRef.current.add(a.id));
          alertsHydratedRef.current = true;
        }

        setCloudAlerts(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'staffAlerts')
    );

    const unsubSuppliers = onSnapshot(
      query(collection(db, 'suppliers'), limit(120)),
      (snap) => {
        const rows: Supplier[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            code: String(data.code ?? d.id),
            name: String(data.name ?? ''),
            contactPerson: String(data.contactPerson ?? ''),
            phone: String(data.phone ?? ''),
            email: String(data.email ?? ''),
            address: String(data.address ?? ''),
            category: String(data.category ?? 'Produce'),
            taxId: String(data.taxId ?? ''),
            paymentTerms: (data.paymentTerms || 'Net 7') as Supplier['paymentTerms'],
            openingBalance: Number(data.openingBalance ?? 0),
            active: Boolean(data.active ?? true),
            notes: String(data.notes ?? ''),
            updatedAt: data.updatedAt ? toDateValue(data.updatedAt) : null,
          };
        });
        rows.sort((a, b) => a.name.localeCompare(b.name));
        setCloudSuppliers(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'suppliers')
    );

    const unsubPurchases = onSnapshot(
      query(collection(db, 'purchases'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setCloudPurchases(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              poNumber: String(data.poNumber ?? d.id),
              supplierId: String(data.supplierId ?? ''),
              supplierName: String(data.supplierName ?? ''),
              orderDate: String(data.orderDate ?? ''),
              expectedDate: String(data.expectedDate ?? ''),
              items: Array.isArray(data.items) ? data.items : [],
              subtotal: Number(data.subtotal ?? 0),
              taxAmount: Number(data.taxAmount ?? 0),
              total: Number(data.total ?? 0),
              amountPaid: Number(data.amountPaid ?? 0),
              paymentMethod: (data.paymentMethod || 'unpaid') as PurchaseOrder['paymentMethod'],
              paymentStatus: (data.paymentStatus || 'unpaid') as PurchaseOrder['paymentStatus'],
              status: (data.status || 'draft') as PurchaseOrder['status'],
              notes: String(data.notes ?? ''),
              receivedAt: data.receivedAt ? toDateValue(data.receivedAt) : null,
              createdAt: toDateValue(data.createdAt),
              updatedAt: toDateValue(data.updatedAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'purchases')
    );

    const unsubCustomers = onSnapshot(
      query(collection(db, 'customers'), limit(200)),
      (snap) => {
        const rows: CustomerRecord[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? ''),
            phone: String(data.phone ?? ''),
            email: String(data.email ?? ''),
            address: String(data.address ?? ''),
            panNumber: data.panNumber ? String(data.panNumber) : undefined,
            segment: (data.segment || 'Regular') as CustomerRecord['segment'],
            loyaltyPoints: Number(data.loyaltyPoints ?? 0),
            lifetimeLoyaltyPoints: Number(data.lifetimeLoyaltyPoints ?? data.loyaltyPoints ?? 0),
            loyaltyTier: (data.loyaltyTier || getLoyaltyTier(Number(data.lifetimeLoyaltyPoints ?? data.loyaltyPoints ?? 0)).id) as LoyaltyTierId,
            khataBalance: Number(data.khataBalance ?? 0),
            creditLimit: Number(data.creditLimit ?? 15000),
            totalOrders: Number(data.totalOrders ?? 0),
            totalSpent: Number(data.totalSpent ?? 0),
            lastOrderDate: data.lastOrderDate ? String(data.lastOrderDate) : undefined,
            notes: String(data.notes ?? ''),
            updatedAt: data.updatedAt ? toDateValue(data.updatedAt) : null,
          };
        });
        rows.sort((a, b) => b.totalSpent - a.totalSpent);
        setCloudCustomers(rows);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'customers')
    );

    const unsubCreditNotes = onSnapshot(
      query(collection(db, 'creditNotes'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        setCloudCreditNotes(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              creditNoteNo: String(data.creditNoteNo ?? d.id),
              fiscalYear: String(data.fiscalYear ?? getBsFiscalYear()),
              originalOrderId: String(data.originalOrderId ?? ''),
              originalInvoiceNo: String(data.originalInvoiceNo ?? ''),
              originalBsDate: data.originalBsDate ? String(data.originalBsDate) : undefined,
              bsDate: String(data.bsDate ?? ''),
              adDate: String(data.adDate ?? ''),
              customerName: String(data.customerName ?? 'Walk-in Guest'),
              customerPan: data.customerPan ? String(data.customerPan) : undefined,
              reason: String(data.reason ?? ''),
              taxableAmount: Number(data.taxableAmount ?? 0),
              exemptAmount: Number(data.exemptAmount ?? 0),
              vatAmount: Number(data.vatAmount ?? 0),
              total: Number(data.total ?? 0),
              issuedBy: String(data.issuedBy ?? ''),
              printCount: Number(data.printCount ?? 0),
              cbmsStatus: (data.cbmsStatus || 'local_ready') as CreditNoteRecord['cbmsStatus'],
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'creditNotes')
    );

    const unsubKhata = onSnapshot(
      query(collection(db, 'khataLedger'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setCloudKhataLedger(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              customerId: String(data.customerId ?? ''),
              customerName: String(data.customerName ?? ''),
              type: data.type === 'payment' ? 'payment' : 'charge',
              amount: Number(data.amount ?? 0),
              method: (data.method || 'khata') as KhataLedgerEntry['method'],
              reference: data.reference ? String(data.reference) : undefined,
              bsDate: String(data.bsDate ?? ''),
              adDate: String(data.adDate ?? ''),
              orderId: data.orderId ? String(data.orderId) : undefined,
              notes: data.notes ? String(data.notes) : undefined,
              recordedBy: String(data.recordedBy ?? ''),
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'khataLedger')
    );

    let unsubStaff: (() => void) | undefined;
    let unsubInvites: (() => void) | undefined;
    if (isAdmin) {
      unsubStaff = onSnapshot(
        query(collection(db, 'staff'), limit(100)),
        (snap) => {
          setCloudStaffAccounts(
            snap.docs.map((d) => {
              const data = d.data();
              const emailVal = String(data.email ?? '');
              return {
                id: d.id,
                username: String(data.username || usernameFromEmail(emailVal)),
                email: emailVal,
                displayName: String(data.displayName ?? ''),
                role: (data.role || 'server') as StaffRole,
                active: Boolean(data.active ?? true),
                createdAt: data.createdAt ? toDateValue(data.createdAt) : null,
              };
            })
          );
        },
        (err) => console.warn('staff list read skipped:', err)
      );

      unsubInvites = onSnapshot(
        query(collection(db, 'staffInvites'), limit(100)),
        (snap) => {
          setCloudStaffInvites(
            snap.docs.map((d) => {
              const data = d.data();
              return {
                id: d.id,
                email: String(data.email ?? d.id),
                displayName: String(data.displayName ?? ''),
                role: (data.role || 'server') as StaffRole,
                active: Boolean(data.active ?? true),
                createdAt: data.createdAt ? toDateValue(data.createdAt) : null,
              };
            })
          );
        },
        (err) => console.warn('staffInvites read skipped:', err)
      );
    }

    const unsubWastage = onSnapshot(
      query(collection(db, 'wastageLogs'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setCloudWastageLogs(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              ingredientSku: String(data.ingredientSku ?? ''),
              ingredientName: String(data.ingredientName ?? ''),
              qty: Number(data.qty ?? 0),
              unit: String(data.unit ?? 'pcs'),
              unitCost: Number(data.unitCost ?? 0),
              totalCost: Number(data.totalCost ?? 0),
              reason: (data.reason || 'Spoiled') as WastageLogEntry['reason'],
              notes: data.notes ? String(data.notes) : undefined,
              loggedBy: String(data.loggedBy ?? 'Staff'),
              bsDate: String(data.bsDate ?? ''),
              adDate: String(data.adDate ?? ''),
              branchId: data.branchId ? String(data.branchId) : undefined,
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => console.warn('wastageLogs read skipped:', err)
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(250)),
      (snap) => {
        setCloudAuditLogs(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              action: String(data.action ?? ''),
              actor: String(data.actor ?? 'Staff'),
              details: String(data.details ?? ''),
              branchId: data.branchId ? String(data.branchId) : undefined,
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => console.warn('auditLogs read skipped:', err)
    );

    const unsubAtt = onSnapshot(
      query(collection(db, 'staffAttendance'), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setCloudAttendance(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              staffEmail: String(data.staffEmail ?? ''),
              staffName: String(data.staffName ?? ''),
              date: String(data.date ?? ''),
              bsDate: String(data.bsDate ?? ''),
              status: (data.status || 'present') as StaffAttendanceEntry['status'],
              clockIn: data.clockIn ? String(data.clockIn) : undefined,
              clockOut: data.clockOut ? String(data.clockOut) : undefined,
              baseSalary: data.baseSalary !== undefined ? Number(data.baseSalary) : undefined,
              branchId: data.branchId ? String(data.branchId) : undefined,
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => console.warn('staffAttendance read skipped:', err)
    );

    const unsubAdv = onSnapshot(
      query(collection(db, 'staffAdvances'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setCloudAdvances(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              staffEmail: String(data.staffEmail ?? ''),
              staffName: String(data.staffName ?? ''),
              amount: Number(data.amount ?? 0),
              type: (data.type || 'peshki') as StaffAdvanceEntry['type'],
              date: String(data.date ?? ''),
              bsDate: String(data.bsDate ?? ''),
              notes: data.notes ? String(data.notes) : undefined,
              recordedBy: String(data.recordedBy ?? 'Admin'),
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => console.warn('staffAdvances read skipped:', err)
    );

    const unsubBranches = onSnapshot(
      query(collection(db, 'branches'), limit(50)),
      (snap) => {
        setCloudBranches(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              code: String(data.code ?? d.id),
              name: String(data.name ?? ''),
              address: String(data.address ?? ''),
              phone: String(data.phone ?? ''),
              active: Boolean(data.active ?? true),
              createdAt: data.createdAt ? toDateValue(data.createdAt) : null,
            };
          })
        );
      },
      (err) => console.warn('branches read skipped:', err)
    );

    const unsubTransfers = onSnapshot(
      query(collection(db, 'stockTransfers'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setCloudStockTransfers(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              fromBranch: String(data.fromBranch ?? ''),
              toBranch: String(data.toBranch ?? ''),
              ingredientSku: String(data.ingredientSku ?? ''),
              ingredientName: String(data.ingredientName ?? ''),
              qty: Number(data.qty ?? 0),
              unit: String(data.unit ?? 'pcs'),
              bsDate: String(data.bsDate ?? ''),
              adDate: String(data.adDate ?? ''),
              notes: data.notes ? String(data.notes) : undefined,
              transferredBy: String(data.transferredBy ?? 'Staff'),
              createdAt: toDateValue(data.createdAt),
            };
          })
        );
      },
      (err) => console.warn('stockTransfers read skipped:', err)
    );

    return () => {
      unsubMeta();
      unsubOrders();
      unsubInv();
      unsubRecipes();
      unsubExp();
      unsubShifts();
      unsubRes();
      unsubAlerts();
      unsubSuppliers();
      unsubPurchases();
      unsubCustomers();
      unsubCreditNotes();
      unsubKhata();
      unsubWastage();
      unsubAudit();
      unsubAtt();
      unsubAdv();
      unsubBranches();
      unsubTransfers();
      if (unsubStaff) unsubStaff();
      if (unsubInvites) unsubInvites();
    };
  }, [authReady, isAdmin, isStaffAuthorized, browserAlertsEnabled]);

  const usingPreviewCatalog = cloudMenu.length === 0;
  const settings = cloudSettings || localSettings;
  const frontpage = cloudFrontpage || localFrontpage;
  const menu = cloudMenu.length > 0 ? cloudMenu : localMenu;
  const modifiers = cloudModifiers.length > 0 ? cloudModifiers : localModifiers;
  const recipes = isStaffAuthorized && cloudRecipes.length > 0 ? cloudRecipes : localRecipes;
  const tables = cloudTables.length > 0 ? cloudTables : localTables;
  const orders = isStaffAuthorized && (workbookInitialized || cloudOrders.length > 0) ? cloudOrders : localOrders;
  const inventory = isStaffAuthorized && cloudInventory.length > 0 ? cloudInventory : localInventory;
  const expenses = isStaffAuthorized && cloudExpenses.length > 0 ? cloudExpenses : localExpenses;
  const shifts = isStaffAuthorized && cloudShifts.length > 0 ? cloudShifts : localShifts;
  const coupons = cloudCoupons.length > 0 ? cloudCoupons : localCoupons;
  const suppliers = isStaffAuthorized && cloudSuppliers.length > 0 ? cloudSuppliers : localSuppliers;
  const purchases = isStaffAuthorized && (workbookInitialized || cloudPurchases.length > 0) ? cloudPurchases : localPurchases;
  const customers = isStaffAuthorized && cloudCustomers.length > 0 ? cloudCustomers : localCustomers;
  const creditNotes = isStaffAuthorized && cloudCreditNotes.length > 0 ? cloudCreditNotes : localCreditNotes;
  const khataLedger = isStaffAuthorized && cloudKhataLedger.length > 0 ? cloudKhataLedger : localKhataLedger;
  const staffAccounts = isAdmin ? cloudStaffAccounts : [];
  const staffInvites = isAdmin ? cloudStaffInvites : localStaffInvites;
  const reservations = isStaffAuthorized && cloudReservations.length > 0 ? cloudReservations : localReservations;
  const alerts = isStaffAuthorized && cloudAlerts.length > 0 ? cloudAlerts : localAlerts;
  const wastageLogs = isStaffAuthorized && cloudWastageLogs.length > 0 ? cloudWastageLogs : localWastageLogs;
  const auditLogs = isStaffAuthorized && cloudAuditLogs.length > 0 ? cloudAuditLogs : localAuditLogs;
  const staffAttendance = isStaffAuthorized && cloudAttendance.length > 0 ? cloudAttendance : localAttendance;
  const staffAdvances = isStaffAuthorized && cloudAdvances.length > 0 ? cloudAdvances : localAdvances;
  const branches = isStaffAuthorized && cloudBranches.length > 0 ? cloudBranches : localBranches;
  const stockTransfers = isStaffAuthorized && cloudStockTransfers.length > 0 ? cloudStockTransfers : localStockTransfers;

  // Keep voice announcement engine synced with active language setting
  useEffect(() => {
    voiceEngine.setLang(settings.voiceLang || 'en-US');
  }, [settings.voiceLang]);

  const formatMoney = useCallback(
    (value: number) =>
      `${settings.currencySymbol}${formatNepaliNumber(Number(value || 0), settings.currencyFormat !== 'western')}`,
    [settings.currencyFormat, settings.currencySymbol]
  );

  const evaluateCoupon = useCallback(
    (rawCode: string, subtotal: number) => {
      const normalized = rawCode.trim().toUpperCase();
      if (!normalized) return { coupon: null, discount: 0 };
      const match = coupons.find((c) => c.code.toUpperCase() === normalized && c.active);
      if (!match) return { coupon: null, discount: 0, error: 'Coupon code not found or inactive.' };
      if (subtotal < match.minSubtotal) {
        return {
          coupon: null,
          discount: 0,
          error: `Minimum order ${settings.currencySymbol}${match.minSubtotal.toFixed(2)} required for ${match.code}.`,
        };
      }
      const discount =
        match.discountType === 'percent'
          ? Math.min(subtotal, Number(((subtotal * match.value) / 100).toFixed(2)))
          : Math.min(subtotal, Number(match.value.toFixed(2)));
      return { coupon: match, discount };
    },
    [coupons, settings.currencySymbol]
  );

  const signIn = useCallback(async (): Promise<{ ok: boolean; error?: string; code?: string }> => {
    try {
      await signInWithGoogle();
      notify('Signed in with Google.');
      return { ok: true };
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
      let error = err instanceof Error ? err.message : 'Google sign-in failed.';
      if (code === 'auth/popup-blocked') {
        error = 'Popup was blocked by your browser. Allow popups or open the app in a new tab.';
      } else if (code === 'auth/popup-closed-by-user') {
        error = 'Google sign-in popup was closed before finishing.';
      } else if (code === 'auth/unauthorized-domain') {
        error = 'This domain is not authorized in Firebase Authentication Settings → Authorized domains.';
      } else if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        error = 'Google sign-in is not enabled yet in Firebase Console.';
      } else if (code === 'auth/network-request-failed') {
        error = 'Network error. Check your internet connection.';
      }
      notify(error, 'crimson');
      return { ok: false, error, code };
    }
  }, [notify]);

  const signInWithPassword = useCallback(
    async (username: string, password: string): Promise<{ ok: boolean; error?: string; code?: string }> => {
      try {
        await signInWithUsernamePassword(username, password);
        notify('Signed in successfully.');
        return { ok: true };
      } catch (err) {
        const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
        let error = 'Invalid username or password.';
        if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found' || code === 'auth/admin-restricted-operation') {
          error = 'Email/Password sign-in is not enabled yet in Firebase Console.';
        } else if (code === 'auth/too-many-requests') {
          error = 'Too many failed attempts. Please wait a minute and try again.';
        } else if (code === 'auth/network-request-failed') {
          error = 'Network error. Check your internet connection.';
        } else if (code === 'auth/invalid-email') {
          error = 'Enter a valid username (letters, numbers, dot, dash, or underscore).';
        } else if (code === 'auth/unauthorized-domain') {
          error = 'This domain is not authorized in Firebase Authentication Settings → Authorized domains.';
        }
        return { ok: false, error, code };
      }
    },
    [notify]
  );

  const signOut = useCallback(async () => {
    await signOutUser();
    notify('Signed out.');
  }, [notify]);

  const toggleVoice = useCallback((enabled: boolean) => {
    setVoiceEnabled(enabled);
    voiceEngine.setEnabled(enabled);
    if (enabled) {
      voiceEngine.announce(`Voice announcements are active for ${settings.restaurantName}.`, 'test', true);
    }
  }, [settings.restaurantName]);

  const setVoiceRate = useCallback((rate: number) => {
    setVoiceRateState(rate);
    voiceEngine.setRate(rate);
  }, []);

  const setVoiceURI = useCallback((uri: string) => {
    setVoiceURIState(uri);
    voiceEngine.setVoiceURI(uri);
  }, []);

  const speakTest = useCallback((text?: string) => {
    voiceEngine.announce(
      text || 'Order 104 for Table 4 is ready at the kitchen pass.',
      'order_ready',
      true
    );
  }, []);

  const seedStarterWorkbook = useCallback(async () => {
    if (!isStaffAuthorized) {
      notify('Sign in as authorized staff to save the workbook locally.', 'amber');
      return;
    }
    try {
      const batch = writeBatch(db);
      for (const item of STARTER_MENU) {
        batch.set(doc(db, 'menu', sanitizeId(item.id)), {
          sku: item.sku.toUpperCase(),
          name: item.name.slice(0, 80),
          category: item.category,
          station: item.station,
          price: Math.max(0, Number(item.price) || 0),
          cost: Math.max(0, Number(item.cost) || 0),
          stockQty: Math.max(0, Math.round(Number(item.stockQty) || 0)),
          available: Boolean(item.available),
          description: (item.description || '').slice(0, 240),
          imageUrl: (item.imageUrl || '').slice(0, 240),
          prepMinutes: Math.max(1, Math.round(Number(item.prepMinutes) || 5)),
          updatedAt: serverTimestamp(),
        });
      }
      for (const m of STARTER_MODIFIERS) {
        batch.set(doc(db, 'modifiers', sanitizeId(m.id)), {
          code: m.code.toUpperCase(),
          group: m.group.slice(0, 40),
          name: m.name.slice(0, 60),
          priceDelta: Math.max(0, Number(m.priceDelta) || 0),
          costDelta: Math.max(0, Number(m.costDelta) || 0),
          selectionType: m.selectionType,
          categories: (m.categories || 'All').slice(0, 140),
          available: Boolean(m.available),
          updatedAt: serverTimestamp(),
        });
      }
      for (const r of STARTER_RECIPES) {
        batch.set(doc(db, 'recipes', sanitizeId(r.id)), {
          menuSku: r.menuSku.toUpperCase(),
          ingredientSku: r.ingredientSku.toUpperCase(),
          qtyPerServing: Math.max(0, Number(r.qtyPerServing) || 0),
          updatedAt: serverTimestamp(),
        });
      }
      for (const tbl of STARTER_TABLES) {
        batch.set(doc(db, 'tables', sanitizeId(tbl.id)), {
          number: Math.max(1, Math.round(Number(tbl.number) || 1)),
          label: tbl.label.slice(0, 40),
          zone: tbl.zone,
          seats: Math.max(1, Math.round(Number(tbl.seats) || 2)),
          status: tbl.status,
          ...(tbl.activeOrderId ? { activeOrderId: tbl.activeOrderId.slice(0, 64) } : {}),
          updatedAt: serverTimestamp(),
        });
      }
      for (const inv of STARTER_INVENTORY) {
        batch.set(doc(db, 'inventory', sanitizeId(inv.id)), {
          sku: inv.sku.toUpperCase(),
          ingredient: inv.ingredient.slice(0, 80),
          category: inv.category.slice(0, 40),
          unit: inv.unit.slice(0, 20),
          onHand: Math.max(0, Number(inv.onHand) || 0),
          reorderLevel: Math.max(0, Number(inv.reorderLevel) || 0),
          unitCost: Math.max(0, Number(inv.unitCost) || 0),
          supplier: inv.supplier.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      }
      for (const c of STARTER_COUPONS) {
        batch.set(doc(db, 'coupons', sanitizeId(c.id)), {
          code: c.code.toUpperCase(),
          discountType: c.discountType,
          value: Math.max(0, Number(c.value) || 0),
          minSubtotal: Math.max(0, Number(c.minSubtotal) || 0),
          active: Boolean(c.active),
          description: (c.description || '').slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      }
      for (const e of STARTER_EXPENSES) {
        batch.set(doc(db, 'expenses', sanitizeId(e.id)), {
          date: e.date,
          category: e.category,
          vendor: e.vendor.slice(0, 80),
          description: (e.description || '').slice(0, 160),
          amount: Math.max(0, Number(e.amount) || 0),
          taxAmount: Math.max(0, Number(e.taxAmount) || 0),
          paymentMethod: e.paymentMethod,
          reference: (e.reference || '').slice(0, 40),
          createdAt: serverTimestamp(),
        });
      }
      for (const s of STARTER_SUPPLIERS) {
        batch.set(doc(db, 'suppliers', sanitizeId(s.id)), {
          code: s.code,
          name: s.name.slice(0, 80),
          contactPerson: s.contactPerson.slice(0, 80),
          phone: s.phone.slice(0, 32),
          email: s.email.slice(0, 120),
          address: s.address.slice(0, 180),
          category: s.category.slice(0, 40),
          taxId: s.taxId.slice(0, 40),
          paymentTerms: s.paymentTerms,
          openingBalance: Math.max(0, Number(s.openingBalance) || 0),
          active: Boolean(s.active),
          notes: s.notes.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      }
      for (const c of STARTER_CUSTOMERS) {
        batch.set(doc(db, 'customers', sanitizeId(c.id)), {
          name: c.name.slice(0, 80),
          phone: c.phone.slice(0, 32),
          email: c.email.slice(0, 120),
          address: c.address.slice(0, 180),
          segment: c.segment,
          loyaltyPoints: Math.max(0, Number(c.loyaltyPoints) || 0),
          totalOrders: Math.max(0, Number(c.totalOrders) || 0),
          totalSpent: Math.max(0, Number(c.totalSpent) || 0),
          lastOrderDate: c.lastOrderDate || '',
          notes: c.notes.slice(0, 240),
          updatedAt: serverTimestamp(),
        });
      }
      for (const po of STARTER_PURCHASES) {
        batch.set(doc(db, 'purchases', sanitizeId(po.id)), {
          poNumber: po.poNumber,
          supplierId: po.supplierId,
          supplierName: po.supplierName.slice(0, 80),
          orderDate: po.orderDate,
          expectedDate: po.expectedDate,
          items: po.items,
          subtotal: po.subtotal,
          taxAmount: po.taxAmount,
          total: po.total,
          amountPaid: po.amountPaid,
          paymentMethod: po.paymentMethod,
          paymentStatus: po.paymentStatus,
          status: po.status,
          notes: po.notes.slice(0, 240),
          ...(po.status === 'received' ? { receivedAt: serverTimestamp() } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'settings', 'bistro'), {
        restaurantName: DEFAULT_SETTINGS.restaurantName.slice(0, 80),
        currencySymbol: DEFAULT_SETTINGS.currencySymbol.slice(0, 6),
        taxLabel: DEFAULT_SETTINGS.taxLabel.slice(0, 16),
        taxRate: Math.max(0, Math.min(0.5, Number(DEFAULT_SETTINGS.taxRate) || 0)),
        address: DEFAULT_SETTINGS.address.slice(0, 120),
        hours: DEFAULT_SETTINGS.hours.slice(0, 80),
        phone: (DEFAULT_SETTINGS.phone || '').slice(0, 32),
        email: (DEFAULT_SETTINGS.email || '').slice(0, 120),
        taxId: (DEFAULT_SETTINGS.taxId || '').slice(0, 40),
        receiptFooter: (DEFAULT_SETTINGS.receiptFooter || '').slice(0, 200),
        loyaltyPointsPerUnit: Number(DEFAULT_SETTINGS.loyaltyPointsPerUnit ?? 1),
        invoicePrefix: (DEFAULT_SETTINGS.invoicePrefix || 'INV-').slice(0, 12),
        poPrefix: (DEFAULT_SETTINGS.poPrefix || 'PO-').slice(0, 12),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'settings', 'frontpage'), {
        ...DEFAULT_FRONTPAGE,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'meta', 'workbook'), {
        initialized: true,
        workbookName: 'Greenleaf Bistro Org Workbook',
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      notify('Starter organization data restored to local browser storage.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch/seedStarterWorkbook');
    }
  }, [isStaffAuthorized, notify]);

  const applyImportedWorkbook = useCallback(
    async (preview: ImportedWorkbookPreview) => {
      if (!isStaffAuthorized) {
        if (preview.menu.length) setLocalMenu(preview.menu);
        if (preview.modifiers.length) setLocalModifiers(preview.modifiers);
        if (preview.inventory.length) setLocalInventory(preview.inventory);
        if (preview.recipes.length) setLocalRecipes(preview.recipes);
        if (preview.expenses.length) setLocalExpenses(preview.expenses);
        if (preview.tables.length) setLocalTables(preview.tables);
        if (preview.coupons.length) setLocalCoupons(preview.coupons);
        notify(`Imported ${preview.fileName} into preview. Sign in to save locally.`, 'amber');
        return;
      }
      try {
        const batch = writeBatch(db);
        for (const item of preview.menu.slice(0, 100)) {
          const id = sanitizeId(item.id || item.sku);
          batch.set(doc(db, 'menu', id), {
            sku: item.sku.toUpperCase(),
            name: item.name.slice(0, 80),
            category: item.category,
            station: item.station,
            price: Math.max(0, Number(item.price) || 0),
            cost: Math.max(0, Number(item.cost) || 0),
            stockQty: Math.max(0, Math.round(Number(item.stockQty) || 0)),
            available: Boolean(item.available),
            description: (item.description || '').slice(0, 240),
            imageUrl: (item.imageUrl || '').slice(0, 240),
            prepMinutes: Math.max(1, Math.round(Number(item.prepMinutes) || 5)),
            updatedAt: serverTimestamp(),
          });
        }
        for (const mod of preview.modifiers.slice(0, 80)) {
          const id = sanitizeId(mod.id || mod.code);
          batch.set(doc(db, 'modifiers', id), {
            code: mod.code.toUpperCase(),
            group: mod.group.slice(0, 40),
            name: mod.name.slice(0, 60),
            priceDelta: Math.max(0, Number(mod.priceDelta) || 0),
            costDelta: Math.max(0, Number(mod.costDelta) || 0),
            selectionType: mod.selectionType === 'single' ? 'single' : 'multi',
            categories: (mod.categories || 'All').slice(0, 140),
            available: Boolean(mod.available),
            updatedAt: serverTimestamp(),
          });
        }
        for (const inv of preview.inventory.slice(0, 80)) {
          const id = sanitizeId(inv.id || inv.sku);
          batch.set(doc(db, 'inventory', id), {
            sku: inv.sku.toUpperCase(),
            ingredient: inv.ingredient.slice(0, 80),
            category: inv.category.slice(0, 40),
            unit: inv.unit.slice(0, 20),
            onHand: Math.max(0, Number(inv.onHand) || 0),
            reorderLevel: Math.max(0, Number(inv.reorderLevel) || 0),
            unitCost: Math.max(0, Number(inv.unitCost) || 0),
            supplier: inv.supplier.slice(0, 80),
            updatedAt: serverTimestamp(),
          });
        }
        for (const rcp of preview.recipes.slice(0, 80)) {
          batch.set(doc(db, 'recipes', sanitizeId(rcp.id || `RCP_${rcp.menuSku}_${rcp.ingredientSku}`)), {
            menuSku: rcp.menuSku.toUpperCase(),
            ingredientSku: rcp.ingredientSku.toUpperCase(),
            qtyPerServing: Math.max(0, Number(rcp.qtyPerServing) || 0),
            updatedAt: serverTimestamp(),
          });
        }
        for (const tbl of preview.tables.slice(0, 40)) {
          batch.set(doc(db, 'tables', `TBL_${String(tbl.number).padStart(2, '0')}`), {
            number: Math.max(1, Math.round(Number(tbl.number) || 1)),
            label: tbl.label.slice(0, 40),
            zone: tbl.zone,
            seats: Math.max(1, Math.round(Number(tbl.seats) || 2)),
            status: tbl.status,
            ...(tbl.activeOrderId ? { activeOrderId: tbl.activeOrderId.slice(0, 64) } : {}),
            updatedAt: serverTimestamp(),
          });
        }
        for (const c of preview.coupons.slice(0, 30)) {
          batch.set(doc(db, 'coupons', sanitizeId(c.id || c.code)), {
            code: c.code.toUpperCase(),
            discountType: c.discountType === 'fixed' ? 'fixed' : 'percent',
            value: Math.max(0, Number(c.value) || 0),
            minSubtotal: Math.max(0, Number(c.minSubtotal) || 0),
            active: Boolean(c.active),
            description: (c.description || '').slice(0, 120),
            updatedAt: serverTimestamp(),
          });
        }
        for (const e of preview.expenses.slice(0, 40)) {
          batch.set(doc(db, 'expenses', sanitizeId(e.id || makeId('EXP'))), {
            date: e.date,
            category: e.category,
            vendor: e.vendor.slice(0, 80),
            description: (e.description || '').slice(0, 160),
            amount: Math.max(0, Number(e.amount) || 0),
            taxAmount: Math.max(0, Number(e.taxAmount) || 0),
            paymentMethod: e.paymentMethod,
            reference: (e.reference || '').slice(0, 40),
            createdAt: serverTimestamp(),
          });
        }
        for (const s of preview.suppliers.slice(0, 40)) {
          batch.set(doc(db, 'suppliers', sanitizeId(s.id || s.code)), {
            code: s.code.slice(0, 24),
            name: s.name.slice(0, 80),
            contactPerson: (s.contactPerson || '').slice(0, 80),
            phone: (s.phone || '').slice(0, 32),
            email: (s.email || '').slice(0, 120),
            address: (s.address || '').slice(0, 180),
            category: (s.category || 'Produce').slice(0, 40),
            taxId: (s.taxId || '').slice(0, 40),
            paymentTerms: s.paymentTerms,
            openingBalance: Math.max(0, Number(s.openingBalance) || 0),
            active: Boolean(s.active),
            notes: '',
            updatedAt: serverTimestamp(),
          });
        }
        for (const c of preview.customers.slice(0, 60)) {
          batch.set(doc(db, 'customers', sanitizeId(c.id || makeId('CUS'))), {
            name: c.name.slice(0, 80),
            phone: (c.phone || '').slice(0, 32),
            email: (c.email || '').slice(0, 120),
            address: (c.address || '').slice(0, 180),
            segment: c.segment,
            loyaltyPoints: Math.max(0, Number(c.loyaltyPoints) || 0),
            totalOrders: Math.max(0, Math.round(Number(c.totalOrders) || 0)),
            totalSpent: Math.max(0, Number(c.totalSpent) || 0),
            lastOrderDate: (c.lastOrderDate || '').slice(0, 30),
            notes: '',
            updatedAt: serverTimestamp(),
          });
        }
        batch.set(doc(db, 'meta', 'workbook'), {
          initialized: true,
          workbookName: preview.fileName.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        notify(`Imported ${preview.fileName} to local browser storage.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'batch/importWorkbook');
      }
    },
    [isStaffAuthorized, notify]
  );

  const saveSettings = useCallback(
    async (next: RestaurantSettings) => {
      setLocalSettings(next);
      if (!isStaffAuthorized) {
        notify('Settings updated locally. Sign in to sync.', 'amber');
        return;
      }
      try {
        await setDoc(doc(db, 'settings', 'bistro'), {
          restaurantName: next.restaurantName.slice(0, 80),
          currencySymbol: next.currencySymbol.slice(0, 8),
          taxLabel: next.taxLabel.slice(0, 16),
          taxRate: Math.max(0, Math.min(0.5, Number(next.taxRate) || 0)),
          address: next.address.slice(0, 120),
          hours: next.hours.slice(0, 80),
          phone: (next.phone || '').slice(0, 32),
          email: (next.email || '').slice(0, 120),
          taxId: (next.taxId || '').slice(0, 40),
          receiptFooter: (next.receiptFooter || '').slice(0, 240),
          loyaltyPointsPerUnit: Math.max(0, Math.min(100, Number(next.loyaltyPointsPerUnit ?? 0.05))),
          invoicePrefix: (next.invoicePrefix || 'INV-').slice(0, 16),
          poPrefix: (next.poPrefix || 'PO-').slice(0, 16),
          countryPreset: next.countryPreset === 'CUSTOM' ? 'CUSTOM' : 'NP',
          currencyFormat: next.currencyFormat === 'western' ? 'western' : 'nepali',
          taxRegMode: next.taxRegMode === 'pan' ? 'pan' : 'vat',
          taxInclusive: Boolean(next.taxInclusive ?? true),
          allowAbbreviatedInvoice: Boolean(next.allowAbbreviatedInvoice ?? true),
          serviceChargeEnabled: Boolean(next.serviceChargeEnabled ?? false),
          serviceChargeRate: Math.max(0, Math.min(0.25, Number(next.serviceChargeRate ?? 0))),
          showBsDates: Boolean(next.showBsDates ?? true),
          fiscalYear: (next.fiscalYear || getBsFiscalYear()).slice(0, 16),
          voiceLang: next.voiceLang === 'ne-NP' ? 'ne-NP' : 'en-US',
          fonepayQrData: (next.fonepayQrData || '').slice(0, 300),
          fonepayLabel: (next.fonepayLabel || '').slice(0, 80),
          esewaId: (next.esewaId || '').slice(0, 40),
          khaltiId: (next.khaltiId || '').slice(0, 40),
          bankAccountInfo: (next.bankAccountInfo || '').slice(0, 140),
          foodmanduCommissionPct: Math.max(0, Math.min(50, Number(next.foodmanduCommissionPct ?? 20))),
          pathaoCommissionPct: Math.max(0, Math.min(50, Number(next.pathaoCommissionPct ?? 18))),
          uiLang: next.uiLang === 'ne' ? 'ne' : 'en',
          managerPin: (next.managerPin || '1234').replace(/\D/g, '').slice(0, 6) || '1234',
          pinRequireDiscount: Boolean(next.pinRequireDiscount ?? true),
          pinRequireVoid: Boolean(next.pinRequireVoid ?? true),
          loyaltyPointValue: Math.max(0, Math.min(1000, Number(next.loyaltyPointValue ?? 1))),
          loyaltyEnabled: next.loyaltyEnabled !== false,
          wifiSsid: (next.wifiSsid || '').slice(0, 64),
          wifiPassword: (next.wifiPassword || '').slice(0, 64),
          wifiEncryption:
            next.wifiEncryption === 'WEP' || next.wifiEncryption === 'nopass' ? next.wifiEncryption : 'WPA',
          feedbackUrl: (next.feedbackUrl || '').slice(0, 240),
          propertyMode:
            next.propertyMode === 'restaurant' || next.propertyMode === 'hotel' ? next.propertyMode : 'both',
          checkInTime: (next.checkInTime || '14:00').slice(0, 12),
          checkOutTime: (next.checkOutTime || '12:00').slice(0, 12),
          ...(next.hotelBusinessDate ? { hotelBusinessDate: next.hotelBusinessDate.slice(0, 20) } : {}),
          updatedAt: serverTimestamp(),
        });
        notify('Organization & Nepal compliance settings saved.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/bistro');
      }
    },
    [isStaffAuthorized, notify]
  );

  const saveFrontpage = useCallback(
    async (next: FrontpageConfig) => {
      setLocalFrontpage(next);
      if (!isStaffAuthorized) {
        notify('Frontpage saved in preview.', 'amber');
        return;
      }
      try {
        await setDoc(doc(db, 'settings', 'frontpage'), {
          bannerEnabled: Boolean(next.bannerEnabled),
          bannerText: next.bannerText.slice(0, 160),
          heroEyebrow: next.heroEyebrow.slice(0, 100),
          heroTitle: (next.heroTitle || DEFAULT_FRONTPAGE.heroTitle).slice(0, 120),
          heroSubtitle: next.heroSubtitle.slice(0, 280),
          heroPrimaryCta: next.heroPrimaryCta.slice(0, 40),
          heroSecondaryCta: next.heroSecondaryCta.slice(0, 40),
          heroImageUrl: next.heroImageUrl.slice(0, 300),
          promoHighlight: next.promoHighlight.slice(0, 80),
          menuTitle: (next.menuTitle || DEFAULT_FRONTPAGE.menuTitle).slice(0, 80),
          menuSubtitle: next.menuSubtitle.slice(0, 200),
          showStockBadge: Boolean(next.showStockBadge),
          showReserveButton: Boolean(next.showReserveButton),
          showCustomizeButton: Boolean(next.showCustomizeButton),
          storyEnabled: Boolean(next.storyEnabled),
          storyTitle: next.storyTitle.slice(0, 100),
          storyBody: next.storyBody.slice(0, 600),
          contactPhone: next.contactPhone.slice(0, 32),
          contactEmail: next.contactEmail.slice(0, 120),
          instagramHandle: next.instagramHandle.slice(0, 60),
          footerNote: next.footerNote.slice(0, 160),
          updatedAt: serverTimestamp(),
        });
        notify('Storefront frontpage published live.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'settings/frontpage');
      }
    },
    [isStaffAuthorized, notify]
  );

  const saveSupplier = useCallback(
    async (sup: Supplier) => {
      const id = sanitizeId(sup.id || sup.code || makeId('SUP'));
      const normalized: Supplier = { ...sup, id, code: (sup.code || id).toUpperCase().slice(0, 24) };
      setLocalSuppliers((prev) =>
        prev.some((s) => s.id === id) ? prev.map((s) => (s.id === id ? normalized : s)) : [...prev, normalized]
      );
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'suppliers', id), {
          code: normalized.code,
          name: normalized.name.slice(0, 80),
          contactPerson: (normalized.contactPerson || '').slice(0, 80),
          phone: (normalized.phone || '').slice(0, 32),
          email: (normalized.email || '').slice(0, 120),
          address: (normalized.address || '').slice(0, 180),
          category: (normalized.category || 'Produce').slice(0, 40),
          taxId: (normalized.taxId || '').slice(0, 40),
          paymentTerms: normalized.paymentTerms,
          openingBalance: Math.max(0, Number(normalized.openingBalance) || 0),
          active: Boolean(normalized.active),
          notes: (normalized.notes || '').slice(0, 240),
          updatedAt: serverTimestamp(),
        });
        notify(`Supplier "${normalized.name}" saved.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `suppliers/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const deleteSupplier = useCallback(
    async (id: string) => {
      setLocalSuppliers((prev) => prev.filter((s) => s.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'suppliers', id));
        notify('Supplier removed.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `suppliers/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const savePurchaseOrder = useCallback(
    async (po: Omit<PurchaseOrder, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => {
      const id = sanitizeId(po.id || makeId('PO'));
      const now = new Date();
      const record: PurchaseOrder = { ...po, id, createdAt: now, updatedAt: now };
      setLocalPurchases((prev) =>
        prev.some((p) => p.id === id) ? prev.map((p) => (p.id === id ? record : p)) : [record, ...prev]
      );
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'purchases', id), {
          poNumber: record.poNumber.slice(0, 32),
          supplierId: record.supplierId.slice(0, 64),
          supplierName: record.supplierName.slice(0, 80),
          orderDate: record.orderDate,
          expectedDate: record.expectedDate || record.orderDate,
          items: record.items.slice(0, 50),
          subtotal: Math.max(0, Number(record.subtotal) || 0),
          taxAmount: Math.max(0, Number(record.taxAmount) || 0),
          total: Math.max(0, Number(record.total) || 0),
          amountPaid: Math.max(0, Number(record.amountPaid) || 0),
          paymentMethod: record.paymentMethod,
          paymentStatus: record.paymentStatus,
          status: record.status,
          notes: (record.notes || '').slice(0, 240),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        notify(`Purchase order ${record.poNumber} saved.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `purchases/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const receivePurchaseOrder = useCallback(
    async (po: PurchaseOrder, postExpense = true) => {
      if (po.status === 'received') return;
      const now = new Date();
      setLocalPurchases((prev) =>
        prev.map((p) => (p.id === po.id ? { ...p, status: 'received', receivedAt: now, updatedAt: now } : p))
      );
      setLocalInventory((prev) =>
        prev.map((inv) => {
          const line = po.items.find((i) => i.sku.toUpperCase() === inv.sku.toUpperCase());
          if (!line) return inv;
          return { ...inv, onHand: Number((inv.onHand + line.qty).toFixed(2)), unitCost: line.unitCost || inv.unitCost };
        })
      );
      if (postExpense) {
        const expId = makeId('EXP');
        setLocalExpenses((prev) => [
          {
            id: expId,
            date: new Date().toISOString().slice(0, 10),
            category: 'Produce',
            vendor: po.supplierName,
            description: `Received PO ${po.poNumber} (${po.items.length} items)`,
            amount: po.subtotal,
            taxAmount: po.taxAmount,
            paymentMethod: po.paymentMethod === 'cash' ? 'cash' : po.paymentMethod === 'card' ? 'card' : 'bank',
            reference: po.poNumber,
            createdAt: now,
          },
          ...prev,
        ]);
      }
      if (!isStaffAuthorized || !cloudPurchases.some((p) => p.id === po.id)) {
        notify(`PO ${po.poNumber} received — stock updated.`);
        return;
      }
      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'purchases', po.id), {
          status: 'received',
          receivedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        for (const line of po.items) {
          const match = cloudInventory.find((inv) => inv.sku.toUpperCase() === line.sku.toUpperCase());
          if (match) {
            batch.update(doc(db, 'inventory', match.id), {
              onHand: Number((match.onHand + line.qty).toFixed(2)),
              unitCost: line.unitCost > 0 ? line.unitCost : match.unitCost,
              updatedAt: serverTimestamp(),
            });
          }
        }
        if (postExpense) {
          const expId = makeId('EXP');
          batch.set(doc(db, 'expenses', expId), {
            date: new Date().toISOString().slice(0, 10),
            category: 'Produce',
            vendor: po.supplierName.slice(0, 80),
            description: `Received PO ${po.poNumber} (${po.items.length} items)`.slice(0, 160),
            amount: Math.max(0, Number(po.subtotal) || 0),
            taxAmount: Math.max(0, Number(po.taxAmount) || 0),
            paymentMethod: po.paymentMethod === 'cash' ? 'cash' : po.paymentMethod === 'card' ? 'card' : 'bank',
            reference: po.poNumber.slice(0, 40),
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
        notify(`PO ${po.poNumber} received — inventory & expenses synced.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `purchases/${po.id}`);
      }
    },
    [cloudInventory, cloudPurchases, isStaffAuthorized, notify]
  );

  const recordPurchasePayment = useCallback(
    async (po: PurchaseOrder, amount: number, method: 'cash' | 'card' | 'bank') => {
      const nextPaid = Math.min(po.total, Number((po.amountPaid + Math.max(0, amount)).toFixed(2)));
      const nextStatus: PurchaseOrder['paymentStatus'] =
        nextPaid >= po.total ? 'paid' : nextPaid > 0 ? 'partial' : 'unpaid';
      setLocalPurchases((prev) =>
        prev.map((p) =>
          p.id === po.id ? { ...p, amountPaid: nextPaid, paymentStatus: nextStatus, paymentMethod: method, updatedAt: new Date() } : p
        )
      );
      if (!isStaffAuthorized || !cloudPurchases.some((p) => p.id === po.id)) {
        notify(`Payment logged for ${po.poNumber}.`);
        return;
      }
      try {
        await updateDoc(doc(db, 'purchases', po.id), {
          amountPaid: nextPaid,
          paymentStatus: nextStatus,
          paymentMethod: method,
          updatedAt: serverTimestamp(),
        });
        notify(`Payment logged for ${po.poNumber}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `purchases/${po.id}`);
      }
    },
    [cloudPurchases, isStaffAuthorized, notify]
  );

  const cancelPurchaseOrder = useCallback(
    async (po: PurchaseOrder) => {
      setLocalPurchases((prev) =>
        prev.map((p) => (p.id === po.id ? { ...p, status: 'cancelled', updatedAt: new Date() } : p))
      );
      if (!isStaffAuthorized || !cloudPurchases.some((p) => p.id === po.id)) return;
      try {
        await updateDoc(doc(db, 'purchases', po.id), { status: 'cancelled', updatedAt: serverTimestamp() });
        notify(`PO ${po.poNumber} cancelled.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `purchases/${po.id}`);
      }
    },
    [cloudPurchases, isStaffAuthorized, notify]
  );

  const deletePurchaseOrder = useCallback(
    async (id: string) => {
      setLocalPurchases((prev) => prev.filter((p) => p.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'purchases', id));
        notify('Purchase order deleted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `purchases/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const saveCustomer = useCallback(
    async (cus: Omit<CustomerRecord, 'id'> & { id?: string }) => {
      const id = sanitizeId(cus.id || makeId('CUS'));
      const normalized: CustomerRecord = { ...cus, id };
      setLocalCustomers((prev) =>
        prev.some((c) => c.id === id) ? prev.map((c) => (c.id === id ? normalized : c)) : [normalized, ...prev]
      );
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'customers', id), {
          name: normalized.name.slice(0, 80),
          phone: (normalized.phone || '').slice(0, 32),
          email: (normalized.email || '').slice(0, 120),
          address: (normalized.address || '').slice(0, 180),
          panNumber: (normalized.panNumber || '').slice(0, 20),
          segment: normalized.segment,
          loyaltyPoints: Math.max(0, Number(normalized.loyaltyPoints) || 0),
          lifetimeLoyaltyPoints: Math.max(
            Math.max(0, Number(normalized.loyaltyPoints) || 0),
            Number(normalized.lifetimeLoyaltyPoints ?? 0)
          ),
          loyaltyTier: getLoyaltyTier(
            Math.max(Number(normalized.loyaltyPoints) || 0, Number(normalized.lifetimeLoyaltyPoints ?? 0))
          ).id,
          khataBalance: Number(normalized.khataBalance ?? 0),
          creditLimit: Math.max(0, Number(normalized.creditLimit ?? 15000)),
          totalOrders: Math.max(0, Math.round(Number(normalized.totalOrders) || 0)),
          totalSpent: Math.max(0, Number(normalized.totalSpent) || 0),
          lastOrderDate: (normalized.lastOrderDate || '').slice(0, 30),
          notes: (normalized.notes || '').slice(0, 240),
          updatedAt: serverTimestamp(),
        });
        const phoneKey = normalizePhoneKey(normalized.phone || '');
        if (phoneKey) {
          const pts = Math.max(0, Math.round(Number(normalized.loyaltyPoints) || 0));
          const life = Math.max(pts, Math.round(Number(normalized.lifetimeLoyaltyPoints ?? 0)));
          await setDoc(doc(db, 'loyaltyCards', phoneKey), {
            phoneKey,
            firstName: firstNameOnly(normalized.name),
            points: pts,
            lifetimePoints: life,
            totalOrders: Math.max(0, Math.round(Number(normalized.totalOrders) || 0)),
            tierId: getLoyaltyTier(life).id,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
        notify(`Customer "${normalized.name}" saved.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `customers/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const lookupLoyaltyCard = useCallback(
    async (phone: string): Promise<LoyaltyCardPublic | null> => {
      const phoneKey = normalizePhoneKey(phone);
      if (!phoneKey) return null;
      const localMatch = customers.find((c) => normalizePhoneKey(c.phone || '') === phoneKey);
      if (localMatch) {
        const life = Math.max(localMatch.loyaltyPoints, localMatch.lifetimeLoyaltyPoints ?? 0);
        return {
          phoneKey,
          firstName: firstNameOnly(localMatch.name),
          points: Math.max(0, Math.round(localMatch.loyaltyPoints)),
          lifetimePoints: Math.round(life),
          totalOrders: localMatch.totalOrders,
          tierId: getLoyaltyTier(life).id,
        };
      }
      try {
        const snap = await getDoc(doc(db, 'loyaltyCards', phoneKey));
        if (!snap.exists()) return null;
        const x = snap.data();
        return {
          phoneKey,
          firstName: String(x.firstName ?? 'Guest'),
          points: Number(x.points ?? 0),
          lifetimePoints: Number(x.lifetimePoints ?? x.points ?? 0),
          totalOrders: Number(x.totalOrders ?? 0),
          tierId: (x.tierId || getLoyaltyTier(Number(x.lifetimePoints ?? x.points ?? 0)).id) as LoyaltyTierId,
          updatedAt: x.updatedAt ? toDateValue(x.updatedAt) : null,
        };
      } catch {
        return null;
      }
    },
    [customers]
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      setLocalCustomers((prev) => prev.filter((c) => c.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'customers', id));
        notify('Customer removed.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `customers/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const createStaffUserAccount = useCallback(
    async (input: {
      username: string;
      displayName: string;
      password: string;
      role: StaffRole;
    }): Promise<{ ok: boolean; error?: string; code?: string }> => {
      if (!isAdmin) {
        return { ok: false, error: 'Only admins can create staff accounts.' };
      }
      if (input.role === 'admin' && !isBootstrappedOwner) {
        return { ok: false, error: 'Only the organization owner can create Admin accounts.' };
      }
      const cleanUser = input.username.includes('@') ? input.username.trim().toLowerCase() : cleanUsernameInput(input.username);
      if (!cleanUser || cleanUser.length < 3) {
        return { ok: false, error: 'Username must be at least 3 characters (letters, numbers, dot, dash, underscore).' };
      }
      if (input.password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }
      try {
        const created = await createStaffAuthAccount(cleanUser, input.password);
        const displayName = input.displayName.trim().slice(0, 80) || created.username;
        await setDoc(doc(db, 'staff', created.uid), {
          username: created.username,
          email: created.email,
          displayName,
          role: input.role,
          active: true,
          createdAt: serverTimestamp(),
        });
        if (input.role === 'admin' && isBootstrappedOwner) {
          await setDoc(doc(db, 'admins', created.uid), {
            active: true,
            createdAt: serverTimestamp(),
          });
        }
        notify(`Staff account @${created.username} created.`);
        return { ok: true };
      } catch (err) {
        const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : undefined;
        let error = err instanceof Error ? err.message : 'Failed to create staff account.';
        if (code === 'auth/email-already-in-use') {
          error = `Username "${cleanUser}" is already registered.`;
        } else if (code === 'auth/weak-password') {
          error = 'Password is too weak. Use at least 6 characters.';
        } else if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found' || code === 'auth/admin-restricted-operation') {
          error = 'Email/Password sign-in is not enabled yet in Firebase Console.';
        } else if (code === 'auth/invalid-email') {
          error = 'Invalid username format. Use letters, numbers, dot, dash, or underscore.';
        } else if (code === 'permission-denied') {
          error = 'Database permission denied while saving staff profile. Ensure you signed in as the verified owner.';
        }
        return { ok: false, error, code };
      }
    },
    [isAdmin, isBootstrappedOwner, notify]
  );

  const updateStaffAccount = useCallback(
    async (member: StaffMemberRecord) => {
      if (!isAdmin) {
        notify('Only admins can update staff accounts.', 'amber');
        return;
      }
      if (member.role === 'admin' && !isBootstrappedOwner) {
        notify('Only the organization owner can assign Admin privileges.', 'amber');
        return;
      }
      try {
        await updateDoc(doc(db, 'staff', member.id), {
          username: (member.username || usernameFromEmail(member.email)).slice(0, 40),
          email: member.email,
          displayName: member.displayName.trim().slice(0, 80),
          role: member.role,
          active: member.active,
        });
        if (isBootstrappedOwner) {
          if (member.role === 'admin' && member.active) {
            await setDoc(doc(db, 'admins', member.id), { active: true, createdAt: serverTimestamp() });
          } else {
            await deleteDoc(doc(db, 'admins', member.id)).catch(() => undefined);
          }
        }
        notify(`Updated @${member.username || usernameFromEmail(member.email)}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staff/${member.id}`);
      }
    },
    [isAdmin, isBootstrappedOwner, notify]
  );

  const deleteStaffAccount = useCallback(
    async (uid: string) => {
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'staff', uid));
        if (isBootstrappedOwner) {
          await deleteDoc(doc(db, 'admins', uid)).catch(() => undefined);
        }
        notify('Staff account access removed.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staff/${uid}`);
      }
    },
    [isAdmin, isBootstrappedOwner, notify]
  );

  const saveStaffInvite = useCallback(
    async (member: { email: string; displayName: string; role: StaffRole; active: boolean }) => {
      const emailLower = member.email.trim().toLowerCase();
      if (!emailLower || !emailLower.includes('@')) {
        notify('Enter a valid email address.', 'amber');
        return;
      }
      const rec: StaffMemberRecord = {
        id: emailLower,
        email: emailLower,
        displayName: member.displayName.trim().slice(0, 80),
        role: member.role,
        active: member.active,
        createdAt: new Date(),
      };
      setLocalStaffInvites((prev) =>
        prev.some((m) => m.id === emailLower) ? prev.map((m) => (m.id === emailLower ? rec : m)) : [...prev, rec]
      );
      if (!isAdmin) {
        notify('Only admins can update team access.', 'amber');
        return;
      }
      try {
        await setDoc(doc(db, 'staffInvites', emailLower), {
          email: emailLower,
          displayName: rec.displayName,
          role: rec.role,
          active: rec.active,
          createdAt: serverTimestamp(),
        });
        notify(`Staff access updated for ${emailLower}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `staffInvites/${emailLower}`);
      }
    },
    [isAdmin, notify]
  );

  const deleteStaffInvite = useCallback(
    async (emailKey: string) => {
      setLocalStaffInvites((prev) => prev.filter((m) => m.id !== emailKey));
      if (!isAdmin) return;
      try {
        await deleteDoc(doc(db, 'staffInvites', emailKey));
        notify('Staff access revoked.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staffInvites/${emailKey}`);
      }
    },
    [isAdmin, notify]
  );

  const saveMenuItem = useCallback(
    async (item: MenuItem) => {
      const id = sanitizeId(item.id || item.sku);
      const normalized: MenuItem = { ...item, id, sku: item.sku.toUpperCase() };
      if (!isStaffAuthorized || usingPreviewCatalog) {
        setLocalMenu((prev) =>
          prev.some((m) => m.id === id) ? prev.map((m) => (m.id === id ? normalized : m)) : [...prev, normalized]
        );
        if (!isStaffAuthorized) return;
      }
      try {
        await setDoc(doc(db, 'menu', id), {
          sku: normalized.sku,
          name: normalized.name.slice(0, 80),
          category: normalized.category,
          station: normalized.station,
          price: Math.max(0, Number(normalized.price) || 0),
          cost: Math.max(0, Number(normalized.cost) || 0),
          stockQty: Math.max(0, Math.round(Number(normalized.stockQty) || 0)),
          available: Boolean(normalized.available),
          description: (normalized.description || '').slice(0, 240),
          imageUrl: (normalized.imageUrl || '').slice(0, 240),
          prepMinutes: Math.max(1, Math.round(Number(normalized.prepMinutes) || 5)),
          ...(normalized.nameNp ? { nameNp: normalized.nameNp.slice(0, 80) } : {}),
          ...(normalized.isCombo !== undefined ? { isCombo: Boolean(normalized.isCombo) } : {}),
          ...(normalized.comboItems ? { comboItems: normalized.comboItems.slice(0, 200) } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `menu/${id}`);
      }
    },
    [isStaffAuthorized, usingPreviewCatalog]
  );

  const deleteMenuItem = useCallback(
    async (id: string) => {
      setLocalMenu((prev) => prev.filter((m) => m.id !== id));
      if (!isStaffAuthorized || usingPreviewCatalog) return;
      try {
        await deleteDoc(doc(db, 'menu', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `menu/${id}`);
      }
    },
    [isStaffAuthorized, usingPreviewCatalog]
  );

  const saveModifier = useCallback(
    async (mod: ModifierOption) => {
      const id = sanitizeId(mod.id || mod.code);
      const normalized = { ...mod, id, code: mod.code.toUpperCase() };
      setLocalModifiers((prev) =>
        prev.some((m) => m.id === id) ? prev.map((m) => (m.id === id ? normalized : m)) : [...prev, normalized]
      );
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'modifiers', id), {
          code: normalized.code,
          group: normalized.group.slice(0, 40),
          name: normalized.name.slice(0, 60),
          priceDelta: Math.max(0, Number(normalized.priceDelta) || 0),
          costDelta: Math.max(0, Number(normalized.costDelta) || 0),
          selectionType: normalized.selectionType,
          categories: normalized.categories.slice(0, 140),
          available: Boolean(normalized.available),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `modifiers/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const deleteModifier = useCallback(
    async (id: string) => {
      setLocalModifiers((prev) => prev.filter((m) => m.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'modifiers', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `modifiers/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const saveRecipe = useCallback(
    async (rcp: RecipeMapping) => {
      const id = sanitizeId(rcp.id || `RCP_${rcp.menuSku}_${rcp.ingredientSku}`);
      const normalized = { ...rcp, id, menuSku: rcp.menuSku.toUpperCase(), ingredientSku: rcp.ingredientSku.toUpperCase() };
      setLocalRecipes((prev) =>
        prev.some((r) => r.id === id) ? prev.map((r) => (r.id === id ? normalized : r)) : [...prev, normalized]
      );
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'recipes', id), {
          menuSku: normalized.menuSku,
          ingredientSku: normalized.ingredientSku,
          qtyPerServing: Math.max(0, Number(normalized.qtyPerServing) || 0),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `recipes/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const deleteRecipe = useCallback(
    async (id: string) => {
      setLocalRecipes((prev) => prev.filter((r) => r.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'recipes', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `recipes/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const saveInventoryItem = useCallback(
    async (item: InventoryItem) => {
      const id = sanitizeId(item.id || item.sku);
      const normalized = { ...item, id, sku: item.sku.toUpperCase() };
      setLocalInventory((prev) =>
        prev.some((i) => i.id === id) ? prev.map((i) => (i.id === id ? normalized : i)) : [...prev, normalized]
      );
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'inventory', id), {
          sku: normalized.sku,
          ingredient: normalized.ingredient.slice(0, 80),
          category: normalized.category.slice(0, 40),
          unit: normalized.unit.slice(0, 20),
          onHand: Math.max(0, Number(normalized.onHand) || 0),
          reorderLevel: Math.max(0, Number(normalized.reorderLevel) || 0),
          unitCost: Math.max(0, Number(normalized.unitCost) || 0),
          supplier: normalized.supplier.slice(0, 80),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `inventory/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const deleteInventoryItem = useCallback(
    async (id: string) => {
      setLocalInventory((prev) => prev.filter((i) => i.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'inventory', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `inventory/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const saveExpense = useCallback(
    async (exp: Omit<ExpenseEntry, 'id'> & { id?: string }) => {
      const id = sanitizeId(exp.id || makeId('EXP'));
      const entry: ExpenseEntry = { ...exp, id, createdAt: new Date() };
      setLocalExpenses((prev) =>
        prev.some((e) => e.id === id) ? prev.map((e) => (e.id === id ? entry : e)) : [entry, ...prev]
      );
      if (!isStaffAuthorized) {
        notify('Expense logged in preview. Sign in to sync.', 'amber');
        return;
      }
      try {
        await setDoc(doc(db, 'expenses', id), {
          date: entry.date,
          bsDate: entry.bsDate || adToBs(entry.date).iso,
          category: entry.category,
          vendor: entry.vendor.slice(0, 80),
          ...(entry.vendorPan ? { vendorPan: entry.vendorPan.slice(0, 20) } : {}),
          ...(entry.billNo ? { billNo: entry.billNo.slice(0, 40) } : {}),
          description: (entry.description || '').slice(0, 160),
          amount: Math.max(0, Number(entry.amount) || 0),
          taxAmount: Math.max(0, Number(entry.taxAmount) || 0),
          ...(entry.exemptAmount !== undefined ? { exemptAmount: Math.max(0, Number(entry.exemptAmount) || 0) } : {}),
          paymentMethod: entry.paymentMethod,
          reference: (entry.reference || '').slice(0, 40),
          createdAt: serverTimestamp(),
        });
        notify(`Expense logged (${entry.vendor}).`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `expenses/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const deleteExpense = useCallback(
    async (id: string) => {
      setLocalExpenses((prev) => prev.filter((e) => e.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'expenses', id));
        notify('Expense deleted.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const saveShiftClose = useCallback(
    async (shift: Omit<ShiftCloseRecord, 'id' | 'closedAt'>) => {
      const id = makeId('SHF');
      const bsIso = shift.bsDate || adToBs(shift.date).iso;
      const fy = shift.fiscalYear || settings.fiscalYear || getBsFiscalYear(shift.date);
      const rec: ShiftCloseRecord = { ...shift, bsDate: bsIso, fiscalYear: fy, id, closedAt: new Date() };
      setLocalShifts((prev) => [rec, ...prev]);
      if (!isStaffAuthorized) {
        notify('Shift close Z-Report saved locally.', 'amber');
        return;
      }
      try {
        await setDoc(doc(db, 'shifts', id), {
          date: shift.date,
          bsDate: bsIso,
          fiscalYear: fy,
          openedBy: (shift.openedBy || user?.displayName || 'Manager').slice(0, 80),
          openingFloat: Math.max(0, Number(shift.openingFloat) || 0),
          cashSales: Math.max(0, Number(shift.cashSales) || 0),
          cardSales: Math.max(0, Number(shift.cardSales) || 0),
          fonepaySales: Math.max(0, Number(shift.fonepaySales ?? 0)),
          esewaSales: Math.max(0, Number(shift.esewaSales ?? 0)),
          khaltiSales: Math.max(0, Number(shift.khaltiSales ?? 0)),
          bankSales: Math.max(0, Number(shift.bankSales ?? 0)),
          khataIssued: Math.max(0, Number(shift.khataIssued ?? 0)),
          khataCollected: Math.max(0, Number(shift.khataCollected ?? 0)),
          onlineSales: Math.max(0, Number(shift.onlineSales) || 0),
          cashExpenses: Math.max(0, Number(shift.cashExpenses) || 0),
          expectedCash: Number(shift.expectedCash) || 0,
          countedCash: Math.max(0, Number(shift.countedCash) || 0),
          variance: Number(shift.variance) || 0,
          notes: (shift.notes || '').slice(0, 200),
          closedAt: serverTimestamp(),
        });
        notify('Shift Close Z-Report saved to cloud.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `shifts/${id}`);
      }
    },
    [isStaffAuthorized, notify, user]
  );

  const saveCoupon = useCallback(
    async (coupon: CouponCode) => {
      const id = sanitizeId(coupon.id || `CPN_${coupon.code}`);
      const normalized = { ...coupon, id, code: coupon.code.toUpperCase() };
      setLocalCoupons((prev) =>
        prev.some((c) => c.id === id) ? prev.map((c) => (c.id === id ? normalized : c)) : [...prev, normalized]
      );
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'coupons', id), {
          code: normalized.code,
          discountType: normalized.discountType,
          value: Math.max(0, Number(normalized.value) || 0),
          minSubtotal: Math.max(0, Number(normalized.minSubtotal) || 0),
          active: Boolean(normalized.active),
          description: (normalized.description || '').slice(0, 120),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `coupons/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const deleteCoupon = useCallback(
    async (id: string) => {
      setLocalCoupons((prev) => prev.filter((c) => c.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'coupons', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `coupons/${id}`);
      }
    },
    [isStaffAuthorized]
  );

  const saveTable = useCallback(
    async (table: DiningTable) => {
      const id = table.id || `TBL_${String(table.number).padStart(2, '0')}`;
      setLocalTables((prev) =>
        prev.some((t) => t.id === id) ? prev.map((t) => (t.id === id ? { ...table, id } : t)) : [...prev, { ...table, id }]
      );
      if (!isStaffAuthorized || cloudTables.length === 0) return;
      try {
        await setDoc(doc(db, 'tables', id), {
          number: table.number,
          label: table.label.slice(0, 40),
          zone: table.zone,
          seats: table.seats,
          status: table.status,
          ...(table.activeOrderId ? { activeOrderId: table.activeOrderId } : {}),
          ...(table.floorX !== undefined ? { floorX: Math.round(table.floorX) } : {}),
          ...(table.floorY !== undefined ? { floorY: Math.round(table.floorY) } : {}),
          ...(table.mergedWith !== undefined ? { mergedWith: table.mergedWith } : {}),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `tables/${id}`);
      }
    },
    [cloudTables.length, isStaffAuthorized]
  );

  const deleteTable = useCallback(
    async (id: string) => {
      setLocalTables((prev) => prev.filter((t) => t.id !== id));
      if (!isStaffAuthorized || cloudTables.length === 0) return;
      try {
        await deleteDoc(doc(db, 'tables', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `tables/${id}`);
      }
    },
    [cloudTables.length, isStaffAuthorized]
  );

  const submitReservation = useCallback(
    async (input: {
      guestName: string;
      guestPhone?: string;
      partySize: number;
      date: string;
      time: string;
      zone: TableZone | 'Any';
      notes?: string;
    }) => {
      const id = makeId('RES');
      const alertId = makeId('ALT');
      const newRes: TableReservation = {
        id,
        ...input,
        status: 'pending',
        createdAt: new Date(),
      };
      const message = `New reservation: ${input.guestName} for ${input.partySize} on ${input.date} at ${input.time}.`;
      setLocalReservations((prev) => [newRes, ...prev]);
      setLocalAlerts((prev) => [
        { id: alertId, type: 'reservation', message, read: false, createdAt: new Date() },
        ...prev,
      ]);

      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'reservations', id), {
          guestName: input.guestName.slice(0, 80),
          ...(input.guestPhone ? { guestPhone: input.guestPhone.slice(0, 32) } : {}),
          partySize: Math.max(1, Math.min(30, input.partySize)),
          date: input.date,
          time: input.time,
          zone: input.zone,
          ...(input.notes ? { notes: input.notes.slice(0, 200) } : {}),
          status: 'pending',
          createdAt: serverTimestamp(),
        });
        batch.set(doc(db, 'staffAlerts', alertId), {
          type: 'reservation',
          message: message.slice(0, 240),
          read: false,
          createdAt: serverTimestamp(),
        });
        await batch.commit();
      } catch (err) {
        console.warn('Reservation saved locally:', err);
      }
      notify('Table reservation request sent!');
    },
    [notify]
  );

  const updateReservationStatus = useCallback(
    async (res: TableReservation, status: TableReservation['status']) => {
      setLocalReservations((prev) => prev.map((r) => (r.id === res.id ? { ...r, status } : r)));
      if (!isStaffAuthorized || !cloudReservations.some((r) => r.id === res.id)) return;
      try {
        await updateDoc(doc(db, 'reservations', res.id), { status });
        notify(`Reservation for ${res.guestName} marked ${status}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `reservations/${res.id}`);
      }
    },
    [cloudReservations, isStaffAuthorized, notify]
  );

  const deleteReservation = useCallback(
    async (id: string) => {
      setLocalReservations((prev) => prev.filter((r) => r.id !== id));
      if (!isStaffAuthorized || !cloudReservations.some((r) => r.id === id)) return;
      try {
        await deleteDoc(doc(db, 'reservations', id));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `reservations/${id}`);
      }
    },
    [cloudReservations, isStaffAuthorized]
  );

  const deductRecipeInventory = useCallback(
    async (items: OrderLineItem[]) => {
      const deltas = new Map<string, number>();
      for (const line of items) {
        const matches = recipes.filter((r) => r.menuSku.toUpperCase() === line.sku.toUpperCase());
        for (const r of matches) {
          deltas.set(r.ingredientSku, (deltas.get(r.ingredientSku) ?? 0) + r.qtyPerServing * line.qty);
        }
      }
      if (deltas.size === 0) return;

      const updatedInv: InventoryItem[] = [];
      const lowTriggered: InventoryItem[] = [];
      setLocalInventory((prev) =>
        prev.map((inv) => {
          const used = deltas.get(inv.sku);
          if (!used) return inv;
          const nextQty = Math.max(0, Number((inv.onHand - used).toFixed(2)));
          const updated = { ...inv, onHand: nextQty };
          updatedInv.push(updated);
          if (inv.onHand > inv.reorderLevel && nextQty <= inv.reorderLevel) {
            lowTriggered.push(updated);
          }
          return updated;
        })
      );

      if (lowTriggered.length > 0) {
        lowTriggered.forEach((inv) => {
          setLocalAlerts((prev) => [
            {
              id: makeId('ALT'),
              type: 'low_stock',
              message: `Low stock warning: ${inv.ingredient} is at ${inv.onHand} ${inv.unit} (reorder at ${inv.reorderLevel}).`,
              read: false,
              createdAt: new Date(),
            },
            ...prev,
          ]);
        });
      }

      if (isStaffAuthorized && cloudInventory.length > 0) {
        try {
          const batch = writeBatch(db);
          for (const inv of updatedInv) {
            const existingCloud = cloudInventory.find((c) => c.sku === inv.sku);
            if (!existingCloud) continue;
            const used = deltas.get(inv.sku) ?? 0;
            const nextQty = Math.max(0, Number((existingCloud.onHand - used).toFixed(2)));
            batch.update(doc(db, 'inventory', existingCloud.id), {
              onHand: nextQty,
              updatedAt: serverTimestamp(),
            });
            if (existingCloud.onHand > existingCloud.reorderLevel && nextQty <= existingCloud.reorderLevel) {
              const alertId = makeId('ALT');
              batch.set(doc(db, 'staffAlerts', alertId), {
                type: 'low_stock',
                message: `Low stock warning: ${existingCloud.ingredient} dropped to ${nextQty} ${existingCloud.unit}.`,
                read: false,
                createdAt: serverTimestamp(),
              });
            }
          }
          await batch.commit();
        } catch (err) {
          console.warn('Inventory deduction skipped:', err);
        }
      }
    },
    [cloudInventory, isStaffAuthorized, recipes]
  );

  const placeOrder = useCallback(
    async (input: PlaceOrderInput): Promise<{
      orderId: string;
      orderNumber: number;
      fiscalInvoiceNo?: string;
      kotNumber?: number;
      botNumber?: number;
    }> => {
      let orderId = makeId('ORD');
      const alertId = makeId('ALT');
      const currentMax = orders.reduce((max, o) => Math.max(max, o.orderNumber), 103);
      let orderNumber = currentMax + 1;
      const now = new Date();
      const bsInfo = adToBs(now);
      const fiscalYear = settings.fiscalYear || getBsFiscalYear(now);
      const fyOrders = orders.filter((o) => (o.fiscalYear || fiscalYear) === fiscalYear);
      const nextInvoiceSeq = fyOrders.filter((o) => o.fiscalInvoiceNo).length + 1;
      const hasKitchenItems = input.items.some((i) => i.station !== 'Espresso Bar');
      const hasBarItems = input.items.some((i) => i.station === 'Espresso Bar');
      const kotNumber = hasKitchenItems ? fyOrders.filter((o) => o.kotNumber).length + 1 : undefined;
      const botNumber = hasBarItems ? fyOrders.filter((o) => o.botNumber).length + 1 : undefined;

      const menuCostMap = new Map(menu.map((m) => [m.sku, m.cost]));
      const itemsWithCost: OrderLineItem[] = input.items.slice(0, 30).map((line) => {
        const modCost = (line.modifiers || []).reduce((s, m) => s + m.costDelta, 0);
        const unitCost = line.unitCost ?? Number(((menuCostMap.get(line.sku) ?? 0) + modCost).toFixed(2));
        return { ...line, unitCost };
      });

      const subtotal = Number(itemsWithCost.reduce((sum, i) => sum + i.price * i.qty, 0).toFixed(2));
      const couponEval = input.couponCode ? evaluateCoupon(input.couponCode, subtotal) : { discount: 0 };
      const discount = Math.max(0, Math.min(subtotal, Number(input.discount ?? couponEval.discount ?? 0)));
      const tip = Math.max(0, Number(input.tip ?? 0));

      const calc = computeNepalTotals({
        subtotal,
        discount,
        tip,
        taxRate: settings.taxRate,
        taxRegMode: settings.taxRegMode || 'vat',
        taxInclusive: settings.taxInclusive ?? true,
        serviceChargeEnabled: settings.serviceChargeEnabled ?? false,
        serviceChargeRate: settings.serviceChargeRate ?? 0,
      });

      const total = calc.total;
      const isKhata = input.markPaid && isStaffAuthorized && input.paymentMethod === 'khata';
      const paymentStatus = input.markPaid && isStaffAuthorized && !isKhata ? 'paid' : 'unpaid';
      const paymentMethod: PaymentMethod = input.markPaid && isStaffAuthorized ? input.paymentMethod || 'cash' : 'unpaid';

      const cashPaid =
        paymentStatus === 'paid'
          ? paymentMethod === 'cash'
            ? total
            : paymentMethod === 'split'
              ? Math.max(0, Number(input.cashPaid ?? 0))
              : 0
          : 0;
      const cardPaid =
        paymentStatus === 'paid'
          ? paymentMethod === 'card'
            ? total
            : paymentMethod === 'split'
              ? Math.max(0, Number(input.cardPaid ?? 0))
              : 0
          : 0;
      const digitalPaid =
        paymentStatus === 'paid'
          ? paymentMethod === 'fonepay' || paymentMethod === 'esewa' || paymentMethod === 'khalti' || paymentMethod === 'bank' || paymentMethod === 'online'
            ? total
            : paymentMethod === 'split'
              ? Math.max(0, Number(input.digitalPaid ?? total - cashPaid - cardPaid))
              : 0
          : 0;

      const resolvedInvoiceType: InvoiceType =
        settings.taxRegMode === 'pan'
          ? 'pan_bill'
          : input.invoiceType ||
            (settings.allowAbbreviatedInvoice && total <= NEPAL_FISCAL_LIMITS.ABBREVIATED_TAX_INVOICE_LIMIT
              ? 'abbreviated_tax_invoice'
              : 'tax_invoice');

      const shouldIssueFiscal = Boolean(input.markPaid && isStaffAuthorized);
      let fiscalInvoiceNo = shouldIssueFiscal
        ? buildFiscalInvoiceNo(settings.invoicePrefix || 'INV-', fiscalYear, nextInvoiceSeq)
        : undefined;

      const deliveryChannel: DeliveryChannel = input.deliveryChannel || 'direct';
      const commissionRatePct =
        deliveryChannel === 'foodmandu'
          ? Number(settings.foodmanduCommissionPct ?? 20)
          : deliveryChannel === 'pathao'
            ? Number(settings.pathaoCommissionPct ?? 18)
            : 0;
      const agg = commissionRatePct > 0 ? buildAggregatorBreakdown(subtotal - discount, commissionRatePct) : null;
      const cbmsStatus = typeof navigator !== 'undefined' && !navigator.onLine ? 'pending_offline' : 'local_ready';

      const newOrder: OrderRecord = {
        id: orderId,
        orderNumber,
        source: input.source,
        fulfillment: input.fulfillment,
        deliveryChannel,
        tableNumber: input.tableNumber,
        roomNumber: input.roomNumber?.trim() || undefined,
        hotelReservationId: input.hotelReservationId?.trim() || undefined,
        customerId: input.customerId,
        customerName: input.customerName?.trim().slice(0, 80) || undefined,
        customerPhone: input.customerPhone?.trim().slice(0, 32) || undefined,
        customerPan: input.customerPan?.trim().slice(0, 20) || undefined,
        deliveryAddress: input.deliveryAddress?.trim().slice(0, 180) || undefined,
        items: itemsWithCost,
        notes: input.notes?.trim().slice(0, 240) || undefined,
        couponCode: input.couponCode?.trim().toUpperCase() || undefined,
        subtotal,
        discount,
        serviceCharge: calc.serviceCharge,
        taxableAmount: calc.taxableAmount,
        exemptAmount: calc.exemptAmount,
        tax: calc.vatAmount,
        tip,
        total,
        cashPaid,
        cardPaid,
        digitalPaid,
        walletRef: input.walletRef?.trim().slice(0, 80) || undefined,
        commissionRatePct: commissionRatePct || undefined,
        commissionAmount: agg?.commission,
        commissionVat: agg?.commissionVat,
        invoiceType: resolvedInvoiceType,
        fiscalYear,
        fiscalInvoiceNo,
        bsDate: bsInfo.iso,
        kotNumber,
        botNumber,
        locked: shouldIssueFiscal,
        printCount: shouldIssueFiscal ? 1 : 0,
        reprintAuditLog: shouldIssueFiscal
          ? [{ by: user?.displayName || user?.email || 'Cashier', at: now.toISOString(), copyNumber: 1 }]
          : [],
        cbmsStatus,
        status: 'new',
        paymentMethod,
        paymentStatus,
        branchId: input.branchId || (activeBranchId !== 'all' ? activeBranchId : undefined),
        loyaltyPointsRedeemed: input.loyaltyPointsRedeemed || undefined,
        createdAt: now,
        updatedAt: now,
      };

      const speechText = summarizeOrderSpeech(newOrder, settings.voiceLang || 'en-US');
      const newAlert: StaffAlert = {
        id: alertId,
        type: 'new_order',
        tableNumber: input.tableNumber,
        orderNumber,
        message: speechText.slice(0, 240),
        read: false,
        createdAt: now,
      };

      setLocalOrders((prev) => [newOrder, ...prev]);
      setLocalAlerts((prev) => [newAlert, ...prev]);
      if (input.tableNumber) {
        setLocalTables((prev) =>
          prev.map((t) =>
            t.number === input.tableNumber ? { ...t, status: 'occupied', activeOrderId: orderId } : t
          )
        );
      }

      if (!isStaffAuthorized || usingPreviewCatalog) {
        voiceEngine.announce(speechText, 'new_order');
        if (browserAlertsEnabled) {
          showBrowserNotification(`Order #${orderNumber}`, speechText);
        }
      }

      void deductRecipeInventory(itemsWithCost);

      // Auto-upsert customer profile, tier-multiplied loyalty points & Khata balance
      const cleanName = newOrder.customerName || '';
      const isNamedGuest =
        cleanName &&
        !cleanName.toLowerCase().includes('walk-in') &&
        !cleanName.toLowerCase().startsWith('table ');
      let computedEarnedPts = 0;
      let computedLoyaltyTier: LoyaltyTierId | undefined = input.loyaltyTier;
      if (isStaffAuthorized && (input.customerId || newOrder.customerPhone || isNamedGuest)) {
        const match =
          (input.customerId ? customers.find((c) => c.id === input.customerId) : undefined) ||
          customers.find(
            (c) =>
              (newOrder.customerPhone && c.phone && normalizePhoneKey(c.phone) === normalizePhoneKey(newOrder.customerPhone)) ||
              (isNamedGuest && c.name.toLowerCase() === cleanName.toLowerCase())
          );
        const prevLifetime = match ? Math.max(match.loyaltyPoints, match.lifetimeLoyaltyPoints ?? 0) : 0;
        const earnedPts = computeEarnedPoints({
          netAmount: total,
          pointsPerUnit: Number(settings.loyaltyPointsPerUnit ?? 0.05),
          lifetimePoints: prevLifetime,
          enabled: settings.loyaltyEnabled !== false,
        });
        computedEarnedPts = earnedPts;
        const nextLifetime = prevLifetime + earnedPts;
        const nextTier = getLoyaltyTier(nextLifetime).id;
        computedLoyaltyTier = nextTier;
        const cusId = match?.id || sanitizeId(`CUS_${newOrder.customerPhone || cleanName}`);
        const nextKhata = Number(((match?.khataBalance ?? 0) + (isKhata ? total : 0)).toFixed(2));
        const nextPts = match
          ? Math.max(0, match.loyaltyPoints + earnedPts - Math.max(0, Math.round(input.loyaltyPointsRedeemed || 0)))
          : earnedPts;
        const nextCus: CustomerRecord = match
          ? {
              ...match,
              phone: newOrder.customerPhone || match.phone,
              address: newOrder.deliveryAddress || match.address,
              panNumber: newOrder.customerPan || match.panNumber || '',
              loyaltyPoints: nextPts,
              lifetimeLoyaltyPoints: nextLifetime,
              loyaltyTier: nextTier,
              khataBalance: nextKhata,
              totalOrders: match.totalOrders + 1,
              totalSpent: Number((match.totalSpent + total).toFixed(2)),
              lastOrderDate: bsInfo.iso,
            }
          : {
              id: cusId,
              name: cleanName || `Guest ${newOrder.customerPhone}`,
              phone: newOrder.customerPhone || '',
              email: '',
              address: newOrder.deliveryAddress || '',
              panNumber: newOrder.customerPan || '',
              segment: 'Regular',
              loyaltyPoints: nextPts,
              lifetimeLoyaltyPoints: nextLifetime,
              loyaltyTier: nextTier,
              khataBalance: isKhata ? total : 0,
              creditLimit: 15000,
              totalOrders: 1,
              totalSpent: total,
              lastOrderDate: bsInfo.iso,
              notes: '',
            };
        setLocalCustomers((prev) =>
          prev.some((c) => c.id === cusId) ? prev.map((c) => (c.id === cusId ? nextCus : c)) : [nextCus, ...prev]
        );
        void setDoc(doc(db, 'customers', cusId), {
          name: nextCus.name.slice(0, 80),
          phone: (nextCus.phone || '').slice(0, 32),
          email: (nextCus.email || '').slice(0, 120),
          address: (nextCus.address || '').slice(0, 180),
          panNumber: (nextCus.panNumber || '').slice(0, 20),
          segment: nextCus.segment,
          loyaltyPoints: nextCus.loyaltyPoints,
          lifetimeLoyaltyPoints: nextLifetime,
          loyaltyTier: nextTier,
          khataBalance: nextCus.khataBalance ?? 0,
          creditLimit: nextCus.creditLimit ?? 15000,
          totalOrders: nextCus.totalOrders,
          totalSpent: nextCus.totalSpent,
          lastOrderDate: nextCus.lastOrderDate || '',
          notes: (nextCus.notes || '').slice(0, 240),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);

        const phoneKey = normalizePhoneKey(nextCus.phone || '');
        if (phoneKey) {
          void setDoc(doc(db, 'loyaltyCards', phoneKey), {
            phoneKey,
            firstName: firstNameOnly(nextCus.name),
            points: Math.max(0, Math.round(nextPts)),
            lifetimePoints: Math.round(nextLifetime),
            totalOrders: nextCus.totalOrders,
            tierId: nextTier,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }

        if (isKhata) {
          const kId = makeId('KHT');
          const kEntry: KhataLedgerEntry = {
            id: kId,
            customerId: cusId,
            customerName: nextCus.name,
            type: 'charge',
            amount: total,
            method: 'khata',
            reference: fiscalInvoiceNo || `#${orderNumber}`,
            bsDate: bsInfo.iso,
            adDate: now.toISOString().slice(0, 10),
            orderId,
            notes: `Credit sale (${fiscalInvoiceNo || `#${orderNumber}`})`,
            recordedBy: user?.displayName || user?.email || 'Cashier',
            createdAt: now,
          };
          setLocalKhataLedger((prev) => [kEntry, ...prev]);
          void setDoc(doc(db, 'khataLedger', kId), {
            customerId: cusId,
            customerName: nextCus.name.slice(0, 80),
            type: 'charge',
            amount: total,
            method: 'khata',
            reference: (fiscalInvoiceNo || `#${orderNumber}`).slice(0, 60),
            bsDate: bsInfo.iso,
            adDate: now.toISOString().slice(0, 10),
            orderId,
            notes: `Credit sale (${fiscalInvoiceNo || `#${orderNumber}`})`.slice(0, 200),
            recordedBy: (user?.displayName || user?.email || 'Cashier').slice(0, 120),
            createdAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }

      // When the API is reachable, the server is authoritative for order and invoice numbers.
      let serverSubmitted = false;
      if (isApiEnabled() && getApiToken() && isStaffAuthorized && typeof navigator !== 'undefined' && navigator.onLine) {
        const serverPayments: Array<{ method: string; amount: number; reference?: string }> = [];
        if (paymentStatus === 'paid') {
          if (paymentMethod === 'split') {
            if (cashPaid > 0) serverPayments.push({ method: 'cash', amount: cashPaid });
            if (cardPaid > 0) serverPayments.push({ method: 'card', amount: cardPaid });
            if (digitalPaid > 0) serverPayments.push({ method: 'digital', amount: digitalPaid });
          } else {
            const method = ['cash', 'card', 'fonepay', 'esewa', 'khalti', 'bank', 'online'].includes(paymentMethod)
              ? paymentMethod
              : 'cash';
            serverPayments.push({ method, amount: total, reference: newOrder.walletRef });
          }
        }
        try {
          const res = await apiSubmitOrder({
            branchId: newOrder.branchId || 'BR_MAIN',
            source: input.source,
            fulfillment: input.fulfillment,
            tableNumber: input.tableNumber,
            customerName: newOrder.customerName,
            customerPhone: newOrder.customerPhone,
            customerPan: newOrder.customerPan,
            notes: newOrder.notes,
            items: itemsWithCost.map((i) => ({
              sku: i.sku,
              name: i.name,
              station: i.station,
              price: i.price,
              unitCost: i.unitCost,
              qty: i.qty,
              modifiers: i.modifiers,
            })),
            discount,
            tip,
            taxRate: settings.taxRate,
            taxRegMode: settings.taxRegMode || 'vat',
            taxInclusive: settings.taxInclusive ?? true,
            serviceChargeEnabled: settings.serviceChargeEnabled ?? false,
            serviceChargeRate: settings.serviceChargeRate ?? 0,
            markPaid: paymentStatus === 'paid',
            paymentMethod,
            payments: serverPayments,
            invoicePrefix: settings.invoicePrefix || 'INV-',
            clientOpId: `POS_${orderId}`,
          });
          orderId = res.order.id;
          orderNumber = Number(res.order.orderNumber);
          fiscalInvoiceNo = res.fiscalInvoiceNo || undefined;
          serverSubmitted = true;
        } catch (err) {
          notify(
            err instanceof Error
              ? `Server submission failed (${err.message}); saved locally instead.`
              : 'Server submission failed; saved locally instead.',
            'amber'
          );
        }
      }

      try {
        const batch = writeBatch(db);
        const orderPayload: Record<string, unknown> = {
          orderNumber,
          source: input.source,
          fulfillment: input.fulfillment,
          deliveryChannel,
          items: itemsWithCost.map((i) => ({
            sku: i.sku,
            name: i.name,
            station: i.station,
            price: i.price,
            unitCost: i.unitCost ?? 0,
            qty: i.qty,
            ...(i.note ? { note: i.note.slice(0, 120) } : {}),
            ...(i.modifiers?.length ? { modifiers: i.modifiers } : {}),
          })),
          subtotal,
          discount,
          serviceCharge: calc.serviceCharge,
          taxableAmount: calc.taxableAmount,
          exemptAmount: calc.exemptAmount,
          tax: calc.vatAmount,
          tip,
          total,
          cashPaid,
          cardPaid,
          digitalPaid,
          invoiceType: resolvedInvoiceType,
          fiscalYear,
          bsDate: bsInfo.iso,
          locked: shouldIssueFiscal,
          printCount: shouldIssueFiscal ? 1 : 0,
          reprintAuditLog: newOrder.reprintAuditLog,
          cbmsStatus,
          status: 'new',
          paymentMethod,
          paymentStatus,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (input.tableNumber !== undefined) orderPayload.tableNumber = input.tableNumber;
        if (input.customerId) orderPayload.customerId = input.customerId;
        if (newOrder.customerName) orderPayload.customerName = newOrder.customerName;
        if (newOrder.customerPhone) orderPayload.customerPhone = newOrder.customerPhone;
        if (newOrder.customerPan) orderPayload.customerPan = newOrder.customerPan;
        if (newOrder.deliveryAddress) orderPayload.deliveryAddress = newOrder.deliveryAddress;
        if (newOrder.notes) orderPayload.notes = newOrder.notes;
        if (newOrder.couponCode) orderPayload.couponCode = newOrder.couponCode;
        if (newOrder.walletRef) orderPayload.walletRef = newOrder.walletRef;
        if (fiscalInvoiceNo) orderPayload.fiscalInvoiceNo = fiscalInvoiceNo;
        if (kotNumber !== undefined) orderPayload.kotNumber = kotNumber;
        if (botNumber !== undefined) orderPayload.botNumber = botNumber;
        if (commissionRatePct > 0) {
          orderPayload.commissionRatePct = commissionRatePct;
          orderPayload.commissionAmount = agg?.commission ?? 0;
          orderPayload.commissionVat = agg?.commissionVat ?? 0;
        }
        if (newOrder.branchId) orderPayload.branchId = newOrder.branchId;
        if (newOrder.loyaltyPointsRedeemed) orderPayload.loyaltyPointsRedeemed = newOrder.loyaltyPointsRedeemed;
        if (computedEarnedPts > 0) orderPayload.loyaltyPointsEarned = computedEarnedPts;
        if (input.loyaltyDiscount && input.loyaltyDiscount > 0) orderPayload.loyaltyDiscount = Number(input.loyaltyDiscount.toFixed(2));
        if (computedLoyaltyTier) orderPayload.loyaltyTier = computedLoyaltyTier;
        if (input.loyaltyRewardTierId) orderPayload.loyaltyRewardTierId = input.loyaltyRewardTierId.slice(0, 32);
        if (newOrder.roomNumber) orderPayload.roomNumber = newOrder.roomNumber.slice(0, 20);
        if (newOrder.hotelReservationId) orderPayload.hotelReservationId = newOrder.hotelReservationId.slice(0, 128);

        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          enqueueOfflineOrder({
            id: orderId,
            queuedAt: now.toISOString(),
            payload: orderPayload,
            alertPayload: {
              type: 'new_order',
              orderNumber,
              ...(input.tableNumber !== undefined ? { tableNumber: input.tableNumber } : {}),
              message: speechText.slice(0, 240),
              read: false,
            },
          });
          setOfflineQueueCount(loadOfflineQueue().length);
          notify(`Offline mode: Order #${orderNumber} queued & will auto-sync.`, 'amber');
          return { orderId, orderNumber, fiscalInvoiceNo, kotNumber, botNumber };
        }

        if (!serverSubmitted) {
          // Server-backed orders are already mirrored by apiSubmitOrder with authoritative numbers.
          batch.set(doc(db, 'orders', orderId), orderPayload);
        }
        batch.set(doc(db, 'orderStatus', orderId), {
          orderNumber,
          source: input.source,
          fulfillment: input.fulfillment,
          ...(input.tableNumber !== undefined ? { tableNumber: input.tableNumber } : {}),
          itemCount: itemsWithCost.reduce((sum, i) => sum + i.qty, 0),
          total,
          status: 'new',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'staffAlerts', alertId), {
          type: 'new_order',
          orderNumber,
          ...(input.tableNumber !== undefined ? { tableNumber: input.tableNumber } : {}),
          message: speechText.slice(0, 240),
          read: false,
          createdAt: serverTimestamp(),
        });

        if (isStaffAuthorized) {
          if (!serverSubmitted) {
            const fyDocId = sanitizeId(`FY_${fiscalYear.replace('/', '_')}`);
            batch.set(
              doc(db, 'counters', fyDocId),
              {
                invoiceSeq: shouldIssueFiscal ? nextInvoiceSeq : Math.max(0, nextInvoiceSeq - 1),
                ...(kotNumber !== undefined ? { kotSeq: kotNumber } : {}),
                ...(botNumber !== undefined ? { botSeq: botNumber } : {}),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            );
          }
          if (input.tableNumber) {
            const tbl = tables.find((t) => t.number === input.tableNumber);
            if (tbl) {
              batch.update(doc(db, 'tables', tbl.id), {
                status: 'occupied',
                activeOrderId: orderId,
                updatedAt: serverTimestamp(),
              });
            }
          }
        }
        await batch.commit();
      } catch (err) {
        if (isStaffAuthorized) {
          handleFirestoreError(err, OperationType.WRITE, `orders/${orderId}`);
        }
      }

      notify(
        fiscalInvoiceNo
          ? `Issued ${fiscalInvoiceNo} (BS ${bsInfo.iso}).`
          : `Order #${orderNumber} sent to ${kotNumber ? `KOT-${kotNumber}` : ''}${kotNumber && botNumber ? ' / ' : ''}${botNumber ? `BOT-${botNumber}` : ''}.`
      );
      return { orderId, orderNumber, fiscalInvoiceNo, kotNumber, botNumber };
    },
    [
      activeBranchId,
      browserAlertsEnabled,
      customers,
      deductRecipeInventory,
      evaluateCoupon,
      isStaffAuthorized,
      menu,
      notify,
      orders,
      settings,
      tables,
      user,
      usingPreviewCatalog,
    ]
  );

  const advanceOrderStatus = useCallback(
    async (order: OrderRecord, status: OrderStatus) => {
      const now = new Date();
      const readyMsg =
        settings.voiceLang === 'ne-NP'
          ? order.tableNumber
            ? `Table ${order.tableNumber} ko order ${order.orderNumber} ready bhayo.`
            : `Order ${order.orderNumber} ready bhayo.`
          : order.tableNumber
            ? `Order ${order.orderNumber} for Table ${order.tableNumber} is ready for pickup.`
            : `Order ${order.orderNumber} for ${order.customerName || 'counter pickup'} is ready.`;

      setLocalOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, status, updatedAt: now } : o))
      );

      if (status === 'ready') {
        setLocalAlerts((prev) => [
          {
            id: makeId('ALT'),
            type: 'order_ready',
            orderNumber: order.orderNumber,
            tableNumber: order.tableNumber,
            message: readyMsg,
            read: false,
            createdAt: now,
          },
          ...prev,
        ]);
        if (!isStaffAuthorized || cloudOrders.length === 0) {
          voiceEngine.announce(readyMsg, 'order_ready');
          if (browserAlertsEnabled) showBrowserNotification('Order Ready', readyMsg);
        }
      }

      if (!isStaffAuthorized || !cloudOrders.some((o) => o.id === order.id)) {
        notify(`Order #${order.orderNumber} marked ${status}.`);
        return;
      }

      try {
        const batch = writeBatch(db);
        batch.update(doc(db, 'orders', order.id), { status, updatedAt: serverTimestamp() });
        batch.update(doc(db, 'orderStatus', order.id), { status, updatedAt: serverTimestamp() });
        if (status === 'ready') {
          batch.set(doc(db, 'staffAlerts', makeId('ALT')), {
            type: 'order_ready',
            orderNumber: order.orderNumber,
            ...(order.tableNumber !== undefined ? { tableNumber: order.tableNumber } : {}),
            message: readyMsg.slice(0, 240),
            read: false,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
        notify(`Order #${order.orderNumber} marked ${status}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
    },
    [browserAlertsEnabled, cloudOrders, isStaffAuthorized, notify, settings.voiceLang]
  );

  const settleOrderPayment = useCallback(
    async (
      order: OrderRecord,
      method: PaymentMethod,
      opts?: {
        discount?: number;
        tip?: number;
        cashPaid?: number;
        cardPaid?: number;
        digitalPaid?: number;
        walletRef?: string;
        customerId?: string;
        customerPan?: string;
        invoiceType?: InvoiceType;
      }
    ) => {
      const now = new Date();
      const bsInfo = adToBs(now);
      const fiscalYear = order.fiscalYear || settings.fiscalYear || getBsFiscalYear(now);
      const isAlreadyLocked = Boolean(order.locked);
      const nextInvoiceSeq = orders.filter((o) => (o.fiscalYear || fiscalYear) === fiscalYear && o.fiscalInvoiceNo).length + 1;
      const fiscalInvoiceNo =
        order.fiscalInvoiceNo || buildFiscalInvoiceNo(settings.invoicePrefix || 'INV-', fiscalYear, nextInvoiceSeq);

      const safeDiscount = isAlreadyLocked ? order.discount : Math.max(0, Math.min(order.subtotal, opts?.discount ?? order.discount));
      const tip = isAlreadyLocked ? order.tip ?? 0 : Math.max(0, opts?.tip ?? order.tip ?? 0);
      const calc = isAlreadyLocked
        ? {
            serviceCharge: order.serviceCharge ?? 0,
            taxableAmount: order.taxableAmount ?? order.subtotal - order.discount,
            exemptAmount: order.exemptAmount ?? 0,
            vatAmount: order.tax,
            total: order.total,
          }
        : computeNepalTotals({
            subtotal: order.subtotal,
            discount: safeDiscount,
            tip,
            taxRate: settings.taxRate,
            taxRegMode: settings.taxRegMode || 'vat',
            taxInclusive: settings.taxInclusive ?? true,
            serviceChargeEnabled: settings.serviceChargeEnabled ?? false,
            serviceChargeRate: settings.serviceChargeRate ?? 0,
          });

      const total = calc.total;
      const isKhata = method === 'khata';
      const nextPaymentStatus = isKhata ? 'unpaid' : 'paid';
      const cashPaid =
        method === 'cash' ? total : method === 'split' ? Math.max(0, Number(opts?.cashPaid ?? 0)) : 0;
      const cardPaid =
        method === 'card' ? total : method === 'split' ? Math.max(0, Number(opts?.cardPaid ?? 0)) : 0;
      const digitalPaid =
        method === 'fonepay' || method === 'esewa' || method === 'khalti' || method === 'bank' || method === 'online'
          ? total
          : method === 'split'
            ? Math.max(0, Number(opts?.digitalPaid ?? total - cashPaid - cardPaid))
            : 0;
      const resolvedInvType: InvoiceType =
        order.invoiceType ||
        opts?.invoiceType ||
        (settings.taxRegMode === 'pan'
          ? 'pan_bill'
          : settings.allowAbbreviatedInvoice && total <= NEPAL_FISCAL_LIMITS.ABBREVIATED_TAX_INVOICE_LIMIT
            ? 'abbreviated_tax_invoice'
            : 'tax_invoice');

      const updateObj: Partial<OrderRecord> = {
        paymentMethod: method,
        paymentStatus: nextPaymentStatus,
        cashPaid,
        cardPaid,
        digitalPaid,
        walletRef: opts?.walletRef?.trim() || order.walletRef,
        updatedAt: now,
      };
      if (!isAlreadyLocked) {
        Object.assign(updateObj, {
          discount: safeDiscount,
          serviceCharge: calc.serviceCharge,
          taxableAmount: calc.taxableAmount,
          exemptAmount: calc.exemptAmount,
          tax: calc.vatAmount,
          tip,
          total,
          fiscalInvoiceNo,
          fiscalYear,
          bsDate: order.bsDate || bsInfo.iso,
          invoiceType: resolvedInvType,
          customerPan: opts?.customerPan || order.customerPan,
          customerId: opts?.customerId || order.customerId,
          locked: true,
        });
      }

      setLocalOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, ...updateObj } : o)));
      if (order.tableNumber) {
        setLocalTables((prev) =>
          prev.map((t) =>
            t.number === order.tableNumber ? { ...t, status: 'available', activeOrderId: undefined } : t
          )
        );
      }

      if (!isStaffAuthorized || !cloudOrders.some((o) => o.id === order.id)) {
        notify(`${fiscalInvoiceNo} settled (${method.toUpperCase()}).`);
        return;
      }

      try {
        const batch = writeBatch(db);
        const firestorePatch: Record<string, unknown> = {
          paymentMethod: method,
          paymentStatus: nextPaymentStatus,
          cashPaid,
          cardPaid,
          digitalPaid,
          updatedAt: serverTimestamp(),
        };
        if (opts?.walletRef || order.walletRef) firestorePatch.walletRef = (opts?.walletRef || order.walletRef || '').slice(0, 80);
        if (!isAlreadyLocked) {
          Object.assign(firestorePatch, {
            discount: safeDiscount,
            serviceCharge: calc.serviceCharge,
            taxableAmount: calc.taxableAmount,
            exemptAmount: calc.exemptAmount,
            tax: calc.vatAmount,
            tip,
            total,
            fiscalInvoiceNo,
            fiscalYear,
            bsDate: order.bsDate || bsInfo.iso,
            invoiceType: resolvedInvType,
            locked: true,
          });
          if (opts?.customerPan) firestorePatch.customerPan = opts.customerPan.slice(0, 20);
          if (opts?.customerId) firestorePatch.customerId = opts.customerId.slice(0, 128);
        }

        batch.update(doc(db, 'orders', order.id), firestorePatch);
        if (!isAlreadyLocked) {
          batch.update(doc(db, 'orderStatus', order.id), { total, updatedAt: serverTimestamp() });
        }
        if (order.tableNumber) {
          const tbl = tables.find((t) => t.number === order.tableNumber);
          if (tbl) {
            batch.update(doc(db, 'tables', tbl.id), {
              status: 'available',
              activeOrderId: '',
              updatedAt: serverTimestamp(),
            });
          }
        }
        await batch.commit();
        notify(`${fiscalInvoiceNo} ${isKhata ? 'posted to Khata' : `paid (${method.toUpperCase()})`}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
      }
    },
    [cloudOrders, isStaffAuthorized, notify, orders, settings, tables]
  );

  const recordInvoiceReprint = useCallback(
    async (order: OrderRecord): Promise<number> => {
      const nextCount = (order.printCount ?? 0) + 1;
      const entry: ReprintAuditEntry = {
        by: user?.displayName || user?.email || 'Staff',
        at: new Date().toISOString(),
        copyNumber: nextCount,
      };
      const nextLog = [...(order.reprintAuditLog || []).slice(-49), entry];
      setLocalOrders((prev) =>
        prev.map((o) => (o.id === order.id ? { ...o, printCount: nextCount, reprintAuditLog: nextLog } : o))
      );
      if (isStaffAuthorized && cloudOrders.some((o) => o.id === order.id)) {
        try {
          await updateDoc(doc(db, 'orders', order.id), {
            printCount: nextCount,
            reprintAuditLog: nextLog,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
        }
      }
      if (nextCount > 1) {
        notify(`Logged reprint #${nextCount} ("Copy of Original").`, 'amber');
      }
      return nextCount;
    },
    [cloudOrders, isStaffAuthorized, notify, user]
  );

  const issueCreditNote = useCallback(
    async (input: { order: OrderRecord; reason: string }): Promise<CreditNoteRecord | null> => {
      const { order, reason } = input;
      const cleanReason = reason.trim();
      if (cleanReason.length < 3) {
        notify('Please enter a reversal reason for the Credit Note.', 'amber');
        return null;
      }
      const now = new Date();
      const bsInfo = adToBs(now);
      const fiscalYear = order.fiscalYear || settings.fiscalYear || getBsFiscalYear(now);
      const nextSeq = creditNotes.filter((c) => c.fiscalYear === fiscalYear).length + 1;
      const creditNoteNo = buildCreditNoteNo(fiscalYear, nextSeq);
      const id = sanitizeId(`CN_${fiscalYear.replace('/', '_')}_${String(nextSeq).padStart(4, '0')}_${Date.now().toString(36).slice(-3)}`);
      const originalInvoiceNo =
        order.fiscalInvoiceNo || `${settings.invoicePrefix || 'INV-'}${order.orderNumber}`;
      const cbmsStatus = typeof navigator !== 'undefined' && !navigator.onLine ? 'pending_offline' : 'local_ready';
      const note: CreditNoteRecord = {
        id,
        creditNoteNo,
        fiscalYear,
        originalOrderId: order.id,
        originalInvoiceNo,
        originalBsDate: order.bsDate || adToBs(order.createdAt).iso,
        bsDate: bsInfo.iso,
        adDate: now.toISOString().slice(0, 10),
        customerName: order.customerName || 'Walk-in Guest',
        customerPan: order.customerPan,
        reason: cleanReason.slice(0, 240),
        taxableAmount: Number((order.taxableAmount ?? Math.max(0, order.subtotal - order.discount)).toFixed(2)),
        exemptAmount: Number((order.exemptAmount ?? 0).toFixed(2)),
        vatAmount: Number(order.tax.toFixed(2)),
        total: Number(order.total.toFixed(2)),
        issuedBy: user?.displayName || user?.email || 'Admin',
        printCount: 0,
        cbmsStatus,
        createdAt: now,
      };
      setLocalCreditNotes((prev) => [note, ...prev]);
      if (isStaffAuthorized) {
        try {
          await setDoc(doc(db, 'creditNotes', id), {
            creditNoteNo,
            fiscalYear,
            originalOrderId: note.originalOrderId,
            originalInvoiceNo,
            originalBsDate: note.originalBsDate || '',
            bsDate: note.bsDate,
            adDate: note.adDate,
            customerName: note.customerName.slice(0, 80),
            ...(note.customerPan ? { customerPan: note.customerPan.slice(0, 20) } : {}),
            reason: note.reason,
            taxableAmount: note.taxableAmount,
            exemptAmount: note.exemptAmount,
            vatAmount: note.vatAmount,
            total: note.total,
            issuedBy: note.issuedBy.slice(0, 120),
            printCount: 0,
            cbmsStatus,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `creditNotes/${id}`);
          return null;
        }
      }
      notify(`Issued Credit Note ${creditNoteNo} for ${originalInvoiceNo}.`);
      return note;
    },
    [creditNotes, isStaffAuthorized, notify, settings, user]
  );

  const recordKhataPayment = useCallback(
    async (input: {
      customer: CustomerRecord;
      amount: number;
      method: KhataLedgerEntry['method'];
      reference?: string;
      notes?: string;
    }) => {
      const amount = Number(input.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        notify('Enter a valid payment amount.', 'amber');
        return;
      }
      const now = new Date();
      const bsInfo = adToBs(now);
      const id = makeId('KHT');
      const nextBalance = Number(((input.customer.khataBalance ?? 0) - amount).toFixed(2));
      const entry: KhataLedgerEntry = {
        id,
        customerId: input.customer.id,
        customerName: input.customer.name,
        type: 'payment',
        amount,
        method: input.method,
        reference: input.reference?.trim() || undefined,
        bsDate: bsInfo.iso,
        adDate: now.toISOString().slice(0, 10),
        notes: input.notes?.trim() || 'Khata settlement',
        recordedBy: user?.displayName || user?.email || 'Cashier',
        createdAt: now,
      };
      setLocalKhataLedger((prev) => [entry, ...prev]);
      setLocalCustomers((prev) =>
        prev.map((c) => (c.id === input.customer.id ? { ...c, khataBalance: nextBalance } : c))
      );
      if (!isStaffAuthorized) {
        notify(`Khata payment recorded locally.`);
        return;
      }
      try {
        const batch = writeBatch(db);
        batch.set(doc(db, 'khataLedger', id), {
          customerId: entry.customerId,
          customerName: entry.customerName.slice(0, 80),
          type: 'payment',
          amount,
          method: entry.method,
          ...(entry.reference ? { reference: entry.reference.slice(0, 60) } : {}),
          bsDate: entry.bsDate,
          adDate: entry.adDate,
          notes: (entry.notes || '').slice(0, 200),
          recordedBy: entry.recordedBy.slice(0, 120),
          createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'customers', input.customer.id), {
          khataBalance: nextBalance,
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        notify(`Received ${formatMoney(amount)} Khata payment from ${input.customer.name}.`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `khataLedger/${id}`);
      }
    },
    [formatMoney, isStaffAuthorized, notify, user]
  );

  const updateTableStatus = useCallback(
    async (table: DiningTable, status: TableStatus, activeOrderId = '') => {
      setLocalTables((prev) =>
        prev.map((t) => (t.id === table.id ? { ...t, status, activeOrderId: activeOrderId || undefined } : t))
      );
      if (!isStaffAuthorized || !cloudTables.some((t) => t.id === table.id)) return;
      try {
        await updateDoc(doc(db, 'tables', table.id), { status, activeOrderId, updatedAt: serverTimestamp() });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tables/${table.id}`);
      }
    },
    [cloudTables, isStaffAuthorized]
  );

  const sendTableRequest = useCallback(
    async (tableNumber: number, type: 'waiter_call' | 'bill_request') => {
      const alertId = makeId('ALT');
      const message =
        type === 'waiter_call'
          ? `Table ${tableNumber} is requesting a server.`
          : `Table ${tableNumber} requested the bill.`;

      setLocalAlerts((prev) => [{ id: alertId, type, tableNumber, message, read: false, createdAt: new Date() }, ...prev]);
      if (!isStaffAuthorized || cloudAlerts.length === 0) {
        voiceEngine.announce(message, type);
        if (browserAlertsEnabled) showBrowserNotification(`Table ${tableNumber}`, message);
      }

      try {
        await setDoc(doc(db, 'staffAlerts', alertId), {
          type,
          tableNumber,
          message,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // local fallback already applied
      }
      notify(type === 'waiter_call' ? 'Server has been notified.' : 'Bill request sent to counter.');
    },
    [browserAlertsEnabled, cloudAlerts.length, isStaffAuthorized, notify]
  );

  const sendRoomRequest = useCallback(
    async (roomNumber: string, type: 'housekeeping_request' | 'room_service', note?: string) => {
      const alertId = makeId('ALT');
      const cleanRoom = roomNumber.trim().slice(0, 20);
      const message = note?.trim()
        ? `Room ${cleanRoom}: ${note.trim()}`.slice(0, 240)
        : type === 'housekeeping_request'
          ? `Room ${cleanRoom} requested housekeeping / room cleaning.`
          : `Room ${cleanRoom} requested room service.`;

      setLocalAlerts((prev) => [{ id: alertId, type, message, read: false, createdAt: new Date() }, ...prev]);
      if (!isStaffAuthorized || cloudAlerts.length === 0) {
        voiceEngine.announce(message, 'waiter_call');
        if (browserAlertsEnabled) showBrowserNotification(`Room ${cleanRoom}`, message);
      }

      try {
        await setDoc(doc(db, 'staffAlerts', alertId), {
          type,
          roomNumber: cleanRoom,
          message,
          read: false,
          createdAt: serverTimestamp(),
        });
      } catch {
        // local fallback already applied
      }
      notify(type === 'housekeeping_request' ? 'Housekeeping notified.' : 'Room service notified.');
    },
    [browserAlertsEnabled, cloudAlerts.length, isStaffAuthorized, notify]
  );

  const acknowledgeAlert = useCallback(
    async (alert: StaffAlert) => {
      const ackBy = user?.displayName || user?.email || 'Staff';
      setLocalAlerts((prev) => prev.map((a) => (a.id === alert.id ? { ...a, read: true, acknowledgedBy: ackBy } : a)));
      if (!isStaffAuthorized || !cloudAlerts.some((a) => a.id === alert.id)) return;
      try {
        await updateDoc(doc(db, 'staffAlerts', alert.id), { read: true, acknowledgedBy: ackBy.slice(0, 80) });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `staffAlerts/${alert.id}`);
      }
    },
    [cloudAlerts, isStaffAuthorized, user]
  );

  const acknowledgeAllAlerts = useCallback(async () => {
    const ackBy = user?.displayName || user?.email || 'Staff';
    setLocalAlerts((prev) => prev.map((a) => ({ ...a, read: true, acknowledgedBy: ackBy })));
    if (!isStaffAuthorized || cloudAlerts.length === 0) return;
    try {
      const batch = writeBatch(db);
      cloudAlerts.filter((a) => !a.read).slice(0, 50).forEach((a) => {
        batch.update(doc(db, 'staffAlerts', a.id), { read: true, acknowledgedBy: ackBy.slice(0, 80) });
      });
      await batch.commit();
      notify('All notifications acknowledged.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'staffAlerts');
    }
  }, [cloudAlerts, isStaffAuthorized, notify, user]);

  const deleteAlert = useCallback(
    async (alertId: string) => {
      setLocalAlerts((prev) => prev.filter((a) => a.id !== alertId));
      if (!isStaffAuthorized || !cloudAlerts.some((a) => a.id === alertId)) return;
      try {
        await deleteDoc(doc(db, 'staffAlerts', alertId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `staffAlerts/${alertId}`);
      }
    },
    [cloudAlerts, isStaffAuthorized]
  );

  const flushOfflineQueue = useCallback(async (): Promise<number> => {
    if (!isStaffAuthorized || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
    const queue = loadOfflineQueue();
    if (queue.length === 0) return 0;
    let synced = 0;
    for (const item of queue) {
      try {
        await setDoc(doc(db, 'orders', item.id), {
          ...item.payload,
          cbmsStatus: 'local_ready',
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
        await setDoc(doc(db, 'staffAlerts', makeId('ALT')), {
          ...item.alertPayload,
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
        removeOfflineOrder(item.id);
        synced += 1;
      } catch (err) {
        console.warn('Offline queue item failed to sync:', err);
        break;
      }
    }
    setOfflineQueueCount(loadOfflineQueue().length);
    if (synced > 0) {
      notify(`Synced ${synced} offline order${synced === 1 ? '' : 's'} to Firestore.`);
    }
    return synced;
  }, [isStaffAuthorized, notify]);

  useEffect(() => {
    const onOnline = () => {
      void flushOfflineQueue();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flushOfflineQueue]);

  const logAuditEvent = useCallback(
    async (action: string, details: string) => {
      const id = makeId('AUD');
      const actor = user?.displayName || user?.email || 'Cashier';
      const now = new Date();
      const entry: AuditLogEntry = {
        id,
        action: action.slice(0, 60),
        actor: actor.slice(0, 80),
        details: details.slice(0, 240),
        branchId: activeBranchId !== 'all' ? activeBranchId : undefined,
        createdAt: now,
      };
      setLocalAuditLogs((prev) => [entry, ...prev].slice(0, 250));
      if (!isStaffAuthorized) return;
      try {
        await setDoc(doc(db, 'auditLogs', id), {
          action: entry.action,
          actor: entry.actor,
          details: entry.details,
          ...(entry.branchId ? { branchId: entry.branchId } : {}),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Audit log write skipped:', err);
      }
    },
    [activeBranchId, isStaffAuthorized, user]
  );

  const saveWastageLog = useCallback(
    async (entry: Omit<WastageLogEntry, 'id' | 'createdAt' | 'loggedBy' | 'bsDate' | 'adDate'>) => {
      const id = makeId('WST');
      const now = new Date();
      const bsInfo = adToBs(now);
      const loggedBy = user?.displayName || user?.email || 'Kitchen Staff';
      const record: WastageLogEntry = {
        ...entry,
        id,
        loggedBy,
        bsDate: bsInfo.iso,
        adDate: now.toISOString().slice(0, 10),
        branchId: entry.branchId || (activeBranchId !== 'all' ? activeBranchId : undefined),
        createdAt: now,
      };
      setLocalWastageLogs((prev) => [record, ...prev]);

      // Auto-deduct matching inventory item onHand
      const invItem = inventory.find((i) => i.sku.toLowerCase() === entry.ingredientSku.toLowerCase());
      if (invItem) {
        const nextOnHand = Math.max(0, Number((invItem.onHand - entry.qty).toFixed(2)));
        setLocalInventory((prev) => prev.map((i) => (i.id === invItem.id ? { ...i, onHand: nextOnHand } : i)));
        if (isStaffAuthorized && cloudInventory.some((i) => i.id === invItem.id)) {
          await updateDoc(doc(db, 'inventory', invItem.id), {
            onHand: nextOnHand,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }

      if (isStaffAuthorized) {
        try {
          await setDoc(doc(db, 'wastageLogs', id), {
            ingredientSku: record.ingredientSku.slice(0, 40),
            ingredientName: record.ingredientName.slice(0, 80),
            qty: record.qty,
            unit: record.unit.slice(0, 20),
            unitCost: record.unitCost,
            totalCost: record.totalCost,
            reason: record.reason,
            ...(record.notes ? { notes: record.notes.slice(0, 240) } : {}),
            loggedBy: record.loggedBy.slice(0, 80),
            bsDate: record.bsDate,
            adDate: record.adDate,
            ...(record.branchId ? { branchId: record.branchId } : {}),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `wastageLogs/${id}`);
        }
      }
      await logAuditEvent('wastage_logged', `${record.qty} ${record.unit} ${record.ingredientName} (${record.reason})`);
      notify(`Logged wastage: ${record.qty} ${record.unit} ${record.ingredientName}.`);
    },
    [activeBranchId, cloudInventory, inventory, isStaffAuthorized, logAuditEvent, notify, user]
  );

  const saveAttendance = useCallback(
    async (entry: Omit<StaffAttendanceEntry, 'id' | 'createdAt' | 'bsDate'> & { id?: string }) => {
      const id = entry.id || sanitizeId(`ATT_${entry.staffEmail}_${entry.date}`);
      const bsDate = adToBs(entry.date).iso;
      const record: StaffAttendanceEntry = {
        ...entry,
        id,
        bsDate,
        branchId: entry.branchId || (activeBranchId !== 'all' ? activeBranchId : undefined),
        createdAt: new Date(),
      };
      setLocalAttendance((prev) =>
        prev.some((a) => a.id === id) ? prev.map((a) => (a.id === id ? record : a)) : [record, ...prev]
      );
      if (isStaffAuthorized) {
        try {
          await setDoc(doc(db, 'staffAttendance', id), {
            staffEmail: record.staffEmail.slice(0, 120),
            staffName: record.staffName.slice(0, 80),
            date: record.date,
            bsDate: record.bsDate,
            status: record.status,
            ...(record.clockIn ? { clockIn: record.clockIn.slice(0, 16) } : {}),
            ...(record.clockOut ? { clockOut: record.clockOut.slice(0, 16) } : {}),
            ...(record.baseSalary !== undefined ? { baseSalary: record.baseSalary } : {}),
            ...(record.branchId ? { branchId: record.branchId } : {}),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `staffAttendance/${id}`);
        }
      }
      notify(`Attendance saved for ${record.staffName} (${record.status}).`);
    },
    [activeBranchId, isStaffAuthorized, notify]
  );

  const saveStaffAdvance = useCallback(
    async (entry: Omit<StaffAdvanceEntry, 'id' | 'createdAt' | 'bsDate' | 'recordedBy'>) => {
      const id = makeId('ADV');
      const bsDate = adToBs(entry.date).iso;
      const recordedBy = user?.displayName || user?.email || 'Admin';
      const record: StaffAdvanceEntry = {
        ...entry,
        id,
        bsDate,
        recordedBy,
        createdAt: new Date(),
      };
      setLocalAdvances((prev) => [record, ...prev]);
      if (isStaffAuthorized) {
        try {
          await setDoc(doc(db, 'staffAdvances', id), {
            staffEmail: record.staffEmail.slice(0, 120),
            staffName: record.staffName.slice(0, 80),
            amount: record.amount,
            type: record.type,
            date: record.date,
            bsDate: record.bsDate,
            ...(record.notes ? { notes: record.notes.slice(0, 200) } : {}),
            recordedBy: record.recordedBy.slice(0, 80),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `staffAdvances/${id}`);
        }
      }
      notify(`Recorded ${record.type} for ${record.staffName}.`);
    },
    [isStaffAuthorized, notify, user]
  );

  const saveBranch = useCallback(
    async (branch: Omit<BranchRecord, 'id' | 'createdAt'> & { id?: string }) => {
      const id = branch.id || sanitizeId(`BR_${branch.code || branch.name}`);
      const record: BranchRecord = { ...branch, id, code: branch.code.toUpperCase() };
      setLocalBranches((prev) =>
        prev.some((b) => b.id === id) ? prev.map((b) => (b.id === id ? record : b)) : [...prev, record]
      );
      if (isStaffAuthorized) {
        try {
          await setDoc(doc(db, 'branches', id), {
            code: record.code.slice(0, 12),
            name: record.name.slice(0, 80),
            address: record.address.slice(0, 160),
            phone: record.phone.slice(0, 32),
            active: Boolean(record.active),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `branches/${id}`);
        }
      }
      notify(`Branch ${record.name} saved.`);
    },
    [isStaffAuthorized, notify]
  );

  const deleteBranch = useCallback(
    async (id: string) => {
      setLocalBranches((prev) => prev.filter((b) => b.id !== id));
      if (!isStaffAuthorized) return;
      try {
        await deleteDoc(doc(db, 'branches', id));
        notify('Branch removed.');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `branches/${id}`);
      }
    },
    [isStaffAuthorized, notify]
  );

  const saveStockTransfer = useCallback(
    async (entry: Omit<StockTransferRecord, 'id' | 'createdAt' | 'bsDate' | 'adDate' | 'transferredBy'>) => {
      const id = makeId('TRF');
      const now = new Date();
      const bsDate = adToBs(now).iso;
      const adDate = now.toISOString().slice(0, 10);
      const transferredBy = user?.displayName || user?.email || 'Manager';
      const record: StockTransferRecord = {
        ...entry,
        id,
        bsDate,
        adDate,
        transferredBy,
        createdAt: now,
      };
      setLocalStockTransfers((prev) => [record, ...prev]);
      if (isStaffAuthorized) {
        try {
          await setDoc(doc(db, 'stockTransfers', id), {
            fromBranch: record.fromBranch.slice(0, 80),
            toBranch: record.toBranch.slice(0, 80),
            ingredientSku: record.ingredientSku.slice(0, 40),
            ingredientName: record.ingredientName.slice(0, 80),
            qty: record.qty,
            unit: record.unit.slice(0, 20),
            bsDate: record.bsDate,
            adDate: record.adDate,
            ...(record.notes ? { notes: record.notes.slice(0, 200) } : {}),
            transferredBy: record.transferredBy.slice(0, 80),
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `stockTransfers/${id}`);
        }
      }
      await logAuditEvent('stock_transfer', `${record.qty} ${record.unit} ${record.ingredientName}: ${record.fromBranch} → ${record.toBranch}`);
      notify(`Stock transferred to ${record.toBranch}.`);
    },
    [isStaffAuthorized, logAuditEvent, notify, user]
  );

  const saveTablePosition = useCallback(
    async (table: DiningTable, floorX: number, floorY: number) => {
      const updated = { ...table, floorX: Math.round(floorX), floorY: Math.round(floorY) };
      setLocalTables((prev) => prev.map((t) => (t.id === table.id ? updated : t)));
      if (!isStaffAuthorized || cloudTables.length === 0) return;
      try {
        await updateDoc(doc(db, 'tables', table.id), {
          floorX: updated.floorX,
          floorY: updated.floorY,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Table position update skipped:', err);
      }
    },
    [cloudTables.length, isStaffAuthorized]
  );

  const transferTableOrder = useCallback(
    async (fromTable: DiningTable, toTable: DiningTable) => {
      const activeOrder = orders.find(
        (o) =>
          o.id === fromTable.activeOrderId ||
          (o.tableNumber === fromTable.number && o.paymentStatus === 'unpaid' && o.status !== 'cancelled')
      );
      if (!activeOrder) {
        notify(`No active order found on Table ${fromTable.number}.`, 'amber');
        return;
      }
      setLocalOrders((prev) => prev.map((o) => (o.id === activeOrder.id ? { ...o, tableNumber: toTable.number } : o)));
      setLocalTables((prev) =>
        prev.map((t) => {
          if (t.id === fromTable.id) return { ...t, status: 'available', activeOrderId: undefined };
          if (t.id === toTable.id) return { ...t, status: 'occupied', activeOrderId: activeOrder.id };
          return t;
        })
      );
      if (isStaffAuthorized) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'orders', activeOrder.id), {
            tableNumber: toTable.number,
            updatedAt: serverTimestamp(),
          });
          if (cloudTables.some((t) => t.id === fromTable.id)) {
            batch.update(doc(db, 'tables', fromTable.id), {
              status: 'available',
              activeOrderId: '',
              updatedAt: serverTimestamp(),
            });
          }
          if (cloudTables.some((t) => t.id === toTable.id)) {
            batch.update(doc(db, 'tables', toTable.id), {
              status: 'occupied',
              activeOrderId: activeOrder.id,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${activeOrder.id}`);
        }
      }
      await logAuditEvent('table_transfer', `Order #${activeOrder.orderNumber}: Table ${fromTable.number} → Table ${toTable.number}`);
      notify(`Transferred Order #${activeOrder.orderNumber} to Table ${toTable.number}.`);
    },
    [cloudTables, isStaffAuthorized, logAuditEvent, notify, orders]
  );

  const mergeTableOrders = useCallback(
    async (sourceTable: DiningTable, targetTable: DiningTable) => {
      const sourceOrder = orders.find(
        (o) =>
          o.id === sourceTable.activeOrderId ||
          (o.tableNumber === sourceTable.number && o.paymentStatus === 'unpaid' && o.status !== 'cancelled')
      );
      const targetOrder = orders.find(
        (o) =>
          o.id === targetTable.activeOrderId ||
          (o.tableNumber === targetTable.number && o.paymentStatus === 'unpaid' && o.status !== 'cancelled')
      );
      if (!sourceOrder || !targetOrder) {
        notify('Both tables need an active unpaid order to merge.', 'amber');
        return;
      }
      const mergedItems = [...targetOrder.items, ...sourceOrder.items];
      const subtotal = Number(mergedItems.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));
      const discount = Number((targetOrder.discount + sourceOrder.discount).toFixed(2));
      const calc = computeNepalTotals({
        subtotal,
        discount,
        tip: (targetOrder.tip ?? 0) + (sourceOrder.tip ?? 0),
        taxRate: settings.taxRate,
        taxRegMode: settings.taxRegMode || 'vat',
        taxInclusive: settings.taxInclusive ?? true,
        serviceChargeEnabled: settings.serviceChargeEnabled ?? false,
        serviceChargeRate: settings.serviceChargeRate ?? 0,
      });
      setLocalOrders((prev) =>
        prev.map((o) => {
          if (o.id === targetOrder.id) {
            return {
              ...o,
              items: mergedItems,
              subtotal,
              discount,
              serviceCharge: calc.serviceCharge,
              taxableAmount: calc.taxableAmount,
              exemptAmount: calc.exemptAmount,
              tax: calc.vatAmount,
              total: calc.total,
            };
          }
          if (o.id === sourceOrder.id) {
            return { ...o, status: 'cancelled' as OrderStatus, notes: `Merged into #${targetOrder.orderNumber}` };
          }
          return o;
        })
      );
      setLocalTables((prev) =>
        prev.map((t) =>
          t.id === sourceTable.id ? { ...t, status: 'available', activeOrderId: undefined, mergedWith: targetTable.number } : t
        )
      );
      if (isStaffAuthorized) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'orders', targetOrder.id), {
            items: mergedItems,
            subtotal,
            discount,
            serviceCharge: calc.serviceCharge,
            taxableAmount: calc.taxableAmount,
            exemptAmount: calc.exemptAmount,
            tax: calc.vatAmount,
            total: calc.total,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'orders', sourceOrder.id), {
            status: 'cancelled',
            notes: `Merged into #${targetOrder.orderNumber}`,
            updatedAt: serverTimestamp(),
          });
          if (cloudTables.some((t) => t.id === sourceTable.id)) {
            batch.update(doc(db, 'tables', sourceTable.id), {
              status: 'available',
              activeOrderId: '',
              mergedWith: targetTable.number,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `orders/${targetOrder.id}`);
        }
      }
      await logAuditEvent('table_merge', `Merged Table ${sourceTable.number} (#${sourceOrder.orderNumber}) into Table ${targetTable.number} (#${targetOrder.orderNumber})`);
      notify(`Merged Table ${sourceTable.number} into Table ${targetTable.number}.`);
    },
    [cloudTables, isStaffAuthorized, logAuditEvent, notify, orders, settings]
  );

  const splitOrderByItems = useCallback(
    async (order: OrderRecord, selectedIndices: number[], newTableNumber?: number): Promise<OrderRecord | null> => {
      if (selectedIndices.length === 0 || selectedIndices.length >= order.items.length) {
        notify('Select at least one item, leaving at least one on the original bill.', 'amber');
        return null;
      }
      const splitSet = new Set(selectedIndices);
      const splitItems = order.items.filter((_, idx) => splitSet.has(idx));
      const remainingItems = order.items.filter((_, idx) => !splitSet.has(idx));

      const origSubtotal = Number(remainingItems.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));
      const splitSubtotal = Number(splitItems.reduce((s, i) => s + i.price * i.qty, 0).toFixed(2));

      const calcOrig = computeNepalTotals({
        subtotal: origSubtotal,
        discount: 0,
        tip: 0,
        taxRate: settings.taxRate,
        taxRegMode: settings.taxRegMode || 'vat',
        taxInclusive: settings.taxInclusive ?? true,
        serviceChargeEnabled: settings.serviceChargeEnabled ?? false,
        serviceChargeRate: settings.serviceChargeRate ?? 0,
      });
      const calcSplit = computeNepalTotals({
        subtotal: splitSubtotal,
        discount: 0,
        tip: 0,
        taxRate: settings.taxRate,
        taxRegMode: settings.taxRegMode || 'vat',
        taxInclusive: settings.taxInclusive ?? true,
        serviceChargeEnabled: settings.serviceChargeEnabled ?? false,
        serviceChargeRate: settings.serviceChargeRate ?? 0,
      });

      const newOrderId = makeId('ORD');
      const newOrderNum = orders.reduce((m, o) => Math.max(m, o.orderNumber), 103) + 1;
      const now = new Date();
      const bsInfo = adToBs(now);
      const newOrder: OrderRecord = {
        ...order,
        id: newOrderId,
        orderNumber: newOrderNum,
        tableNumber: newTableNumber ?? order.tableNumber,
        items: splitItems,
        subtotal: splitSubtotal,
        discount: 0,
        serviceCharge: calcSplit.serviceCharge,
        taxableAmount: calcSplit.taxableAmount,
        exemptAmount: calcSplit.exemptAmount,
        tax: calcSplit.vatAmount,
        tip: 0,
        total: calcSplit.total,
        cashPaid: 0,
        cardPaid: 0,
        digitalPaid: 0,
        fiscalInvoiceNo: undefined,
        locked: false,
        paymentStatus: 'unpaid',
        paymentMethod: 'unpaid',
        notes: `Split from #${order.orderNumber}`,
        bsDate: bsInfo.iso,
        createdAt: now,
        updatedAt: now,
      };

      setLocalOrders((prev) => [
        newOrder,
        ...prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                items: remainingItems,
                subtotal: origSubtotal,
                serviceCharge: calcOrig.serviceCharge,
                taxableAmount: calcOrig.taxableAmount,
                exemptAmount: calcOrig.exemptAmount,
                tax: calcOrig.vatAmount,
                total: calcOrig.total,
              }
            : o
        ),
      ]);

      if (isStaffAuthorized) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'orders', order.id), {
            items: remainingItems,
            subtotal: origSubtotal,
            serviceCharge: calcOrig.serviceCharge,
            taxableAmount: calcOrig.taxableAmount,
            exemptAmount: calcOrig.exemptAmount,
            tax: calcOrig.vatAmount,
            total: calcOrig.total,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'orders', newOrderId), {
            orderNumber: newOrderNum,
            source: newOrder.source,
            fulfillment: newOrder.fulfillment,
            deliveryChannel: newOrder.deliveryChannel || 'direct',
            ...(newOrder.tableNumber !== undefined ? { tableNumber: newOrder.tableNumber } : {}),
            items: splitItems,
            subtotal: splitSubtotal,
            discount: 0,
            serviceCharge: calcSplit.serviceCharge,
            taxableAmount: calcSplit.taxableAmount,
            exemptAmount: calcSplit.exemptAmount,
            tax: calcSplit.vatAmount,
            tip: 0,
            total: calcSplit.total,
            cashPaid: 0,
            cardPaid: 0,
            digitalPaid: 0,
            invoiceType: newOrder.invoiceType || 'abbreviated_tax_invoice',
            fiscalYear: newOrder.fiscalYear || getBsFiscalYear(now),
            bsDate: bsInfo.iso,
            locked: false,
            printCount: 0,
            cbmsStatus: 'local_ready',
            status: newOrder.status,
            paymentMethod: 'unpaid',
            paymentStatus: 'unpaid',
            notes: `Split from #${order.orderNumber}`,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `orders/${newOrderId}`);
        }
      }
      await logAuditEvent('bill_split', `Split ${splitItems.length} item(s) from #${order.orderNumber} into new check #${newOrderNum}`);
      notify(`Created split check #${newOrderNum}.`);
      return newOrder;
    },
    [isStaffAuthorized, logAuditEvent, notify, orders, settings]
  );

  const value: RestaurantContextValue = {
    user,
    authReady,
    authChecking,
    isStaffAuthorized,
    isAdmin,
    staffRole,
    cloudConnected,
    cloudMenuLoaded,
    usingPreviewCatalog,
    workbookInitialized,
    settings,
    frontpage,
    menu,
    modifiers,
    recipes,
    tables,
    orders,
    inventory,
    expenses,
    shifts,
    coupons,
    suppliers,
    purchases,
    customers,
    creditNotes,
    khataLedger,
    staffAccounts,
    staffInvites,
    isBootstrappedOwner,
    reservations,
    alerts,
    wastageLogs,
    auditLogs,
    staffAttendance,
    staffAdvances,
    branches,
    stockTransfers,
    activeBranchId,
    setActiveBranchId,
    offlineQueueCount,
    flushOfflineQueue,
    voiceLogs,
    voiceEnabled,
    voiceRate,
    voiceURI,
    browserAlertsEnabled,
    toasts,
    formatMoney,
    evaluateCoupon,
    signIn,
    signInWithPassword,
    signOut,
    notify,
    dismissToast,
    toggleVoice,
    setVoiceRate,
    setVoiceURI,
    speakTest,
    setBrowserAlertsEnabled,
    seedStarterWorkbook,
    applyImportedWorkbook,
    saveSettings,
    saveFrontpage,
    saveSupplier,
    deleteSupplier,
    savePurchaseOrder,
    receivePurchaseOrder,
    recordPurchasePayment,
    cancelPurchaseOrder,
    deletePurchaseOrder,
    saveCustomer,
    deleteCustomer,
    lookupLoyaltyCard,
    createStaffUserAccount,
    updateStaffAccount,
    deleteStaffAccount,
    saveStaffInvite,
    deleteStaffInvite,
    saveMenuItem,
    deleteMenuItem,
    saveModifier,
    deleteModifier,
    saveRecipe,
    deleteRecipe,
    saveInventoryItem,
    deleteInventoryItem,
    saveExpense,
    deleteExpense,
    saveShiftClose,
    saveCoupon,
    deleteCoupon,
    saveTable,
    deleteTable,
    submitReservation,
    updateReservationStatus,
    deleteReservation,
    placeOrder,
    advanceOrderStatus,
    settleOrderPayment,
    recordInvoiceReprint,
    issueCreditNote,
    recordKhataPayment,
    updateTableStatus,
    sendTableRequest,
    sendRoomRequest,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    deleteAlert,
    logAuditEvent,
    saveWastageLog,
    saveAttendance,
    saveStaffAdvance,
    saveBranch,
    deleteBranch,
    saveStockTransfer,
    saveTablePosition,
    transferTableOrder,
    mergeTableOrders,
    splitOrderByItems,
  };

  return <RestaurantContext.Provider value={value}>{children}</RestaurantContext.Provider>;
}

export function useRestaurant() {
  const ctx = useContext(RestaurantContext);
  if (!ctx) throw new Error('useRestaurant must be used inside RestaurantProvider');
  return ctx;
}
