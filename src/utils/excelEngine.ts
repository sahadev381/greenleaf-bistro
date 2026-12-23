import * as XLSX from 'xlsx';
import type {
  AuditLogEntry,
  BranchRecord,
  CouponCode,
  CreditNoteRecord,
  CustomerRecord,
  CustomerSegment,
  DiningTable,
  ExpenseCategory,
  ExpenseEntry,
  InventoryItem,
  KitchenStation,
  MenuCategory,
  MenuItem,
  ModifierOption,
  OrderRecord,
  PurchaseOrder,
  RecipeMapping,
  RestaurantSettings,
  ShiftCloseRecord,
  StaffAdvanceEntry,
  StaffAttendanceEntry,
  Supplier,
  SupplierPaymentTerms,
  TableStatus,
  TableZone,
  BanquetBooking,
  FolioItem,
  GuestKycRecord,
  HotelReservation,
  HotelRoom,
  NightAuditRecord,
  RoomType,
  WastageLogEntry,
} from '../types';
import { adToBs, getBsFiscalYear } from './nepal';
import {
  CUSTOMER_SEGMENTS,
  EXPENSE_CATEGORIES,
  KITCHEN_STATIONS,
  MENU_CATEGORIES,
  PAYMENT_TERMS_LIST,
  TABLE_ZONES,
} from '../types';
import { sanitizeId } from '../firebase';

export interface ImportedWorkbookPreview {
  fileName: string;
  menu: MenuItem[];
  modifiers: ModifierOption[];
  inventory: InventoryItem[];
  recipes: RecipeMapping[];
  expenses: ExpenseEntry[];
  tables: DiningTable[];
  coupons: CouponCode[];
  suppliers: Supplier[];
  customers: CustomerRecord[];
  warnings: string[];
  sheetNames: string[];
}

export function exportRestaurantWorkbook(params: {
  menu: MenuItem[];
  modifiers: ModifierOption[];
  orders: OrderRecord[];
  inventory: InventoryItem[];
  recipes: RecipeMapping[];
  expenses: ExpenseEntry[];
  shifts: ShiftCloseRecord[];
  tables: DiningTable[];
  coupons: CouponCode[];
  suppliers?: Supplier[];
  purchases?: PurchaseOrder[];
  customers?: CustomerRecord[];
  creditNotes?: CreditNoteRecord[];
  wastageLogs?: WastageLogEntry[];
  auditLogs?: AuditLogEntry[];
  staffAttendance?: StaffAttendanceEntry[];
  staffAdvances?: StaffAdvanceEntry[];
  branches?: BranchRecord[];
  roomTypes?: RoomType[];
  rooms?: HotelRoom[];
  hotelReservations?: HotelReservation[];
  folioItems?: FolioItem[];
  nightAudits?: NightAuditRecord[];
  banquets?: BanquetBooking[];
  guestKyc?: GuestKycRecord[];
  settings: RestaurantSettings;
  fileName?: string;
}) {
  const {
    menu,
    modifiers,
    orders,
    inventory,
    recipes,
    expenses,
    shifts,
    tables,
    coupons,
    suppliers = [],
    purchases = [],
    customers = [],
    creditNotes = [],
    wastageLogs = [],
    auditLogs = [],
    staffAttendance = [],
    staffAdvances = [],
    branches = [],
    roomTypes = [],
    rooms = [],
    hotelReservations = [],
    folioItems = [],
    nightAudits = [],
    banquets = [],
    guestKyc = [],
    settings,
    fileName,
  } = params;
  const wb = XLSX.utils.book_new();

  // 1. Menu
  const menuRows = menu.map((m) => ({
    SKU: m.sku,
    Name: m.name,
    Category: m.category,
    Station: m.station,
    Price: Number(m.price.toFixed(2)),
    Cost: Number(m.cost.toFixed(2)),
    MarginPct: m.price > 0 ? Number((((m.price - m.cost) / m.price) * 100).toFixed(1)) : 0,
    StockQty: m.stockQty,
    Available: m.available ? 'TRUE' : 'FALSE',
    PrepMinutes: m.prepMinutes,
    Description: m.description || '',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(menuRows), 'Menu');

  // 2. Modifiers
  const modRows = modifiers.map((m) => ({
    Code: m.code,
    Group: m.group,
    Name: m.name,
    PriceDelta: Number(m.priceDelta.toFixed(2)),
    CostDelta: Number(m.costDelta.toFixed(2)),
    SelectionType: m.selectionType,
    Categories: m.categories,
    Available: m.available ? 'TRUE' : 'FALSE',
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(modRows), 'Modifiers');

  // 3. Orders
  const orderRows = orders.map((o) => ({
    OrderNumber: o.orderNumber,
    InvoiceNo: o.fiscalInvoiceNo || `${settings.invoicePrefix || 'INV-'}${o.orderNumber}`,
    FiscalYear: o.fiscalYear || getBsFiscalYear(o.createdAt),
    BSDate: o.bsDate || adToBs(o.createdAt).iso,
    Timestamp: o.createdAt.toISOString(),
    Source: o.source,
    DeliveryChannel: o.deliveryChannel || 'direct',
    Fulfillment: o.fulfillment,
    TableNumber: o.tableNumber ?? '',
    Customer: o.customerName ?? '',
    CustomerPAN: o.customerPan ?? '',
    Items: o.items
      .map((i) => {
        const mods = i.modifiers?.length ? ` [${i.modifiers.map((m) => m.name).join(', ')}]` : '';
        return `${i.qty}x ${i.name}${mods}`;
      })
      .join('; '),
    Coupon: o.couponCode ?? '',
    Subtotal: Number(o.subtotal.toFixed(2)),
    Discount: Number(o.discount.toFixed(2)),
    TaxableAmount: Number((o.taxableAmount ?? Math.max(0, o.subtotal - o.discount)).toFixed(2)),
    ExemptAmount: Number((o.exemptAmount ?? 0).toFixed(2)),
    VATAmount: Number(o.tax.toFixed(2)),
    Tip: Number((o.tip ?? 0).toFixed(2)),
    Total: Number(o.total.toFixed(2)),
    Status: o.status,
    PaymentMethod: o.paymentMethod,
    PaymentStatus: o.paymentStatus,
    WalletRef: o.walletRef ?? '',
    CashPaid: Number((o.cashPaid ?? 0).toFixed(2)),
    CardPaid: Number((o.cardPaid ?? 0).toFixed(2)),
    DigitalPaid: Number((o.digitalPaid ?? 0).toFixed(2)),
    Locked: o.locked ? 'TRUE' : 'FALSE',
    PrintCount: o.printCount ?? 1,
    CBMSStatus: o.cbmsStatus ?? 'local_ready',
    Notes: o.notes ?? '',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(orderRows.length > 0 ? orderRows : [{ OrderNumber: '', Total: 0 }]),
    'Orders'
  );

  // 4. Inventory
  const invRows = inventory.map((inv) => ({
    SKU: inv.sku,
    Ingredient: inv.ingredient,
    Category: inv.category,
    Unit: inv.unit,
    OnHand: inv.onHand,
    ReorderLevel: inv.reorderLevel,
    UnitCost: Number(inv.unitCost.toFixed(2)),
    StockValue: Number((inv.onHand * inv.unitCost).toFixed(2)),
    Status: inv.onHand <= inv.reorderLevel ? 'LOW STOCK' : 'OK',
    Supplier: inv.supplier,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(invRows), 'Inventory');

  // 5. Recipes
  const rcpRows = recipes.map((r) => ({
    MenuSKU: r.menuSku,
    IngredientSKU: r.ingredientSku,
    QtyPerServing: r.qtyPerServing,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rcpRows), 'Recipes');

  // 6. Expenses
  const expRows = expenses.map((e) => ({
    Date: e.date,
    Category: e.category,
    Vendor: e.vendor,
    Description: e.description,
    Amount: Number(e.amount.toFixed(2)),
    TaxAmount: Number(e.taxAmount.toFixed(2)),
    PaymentMethod: e.paymentMethod,
    Reference: e.reference,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(expRows), 'Expenses');

  // 7. PnL Summary
  const menuCostMap = new Map(menu.map((m) => [m.sku, m.cost]));
  const activeOrders = orders.filter((o) => o.status !== 'cancelled');
  const grossSales = activeOrders.reduce((s, o) => s + o.subtotal, 0);
  const discounts = activeOrders.reduce((s, o) => s + o.discount, 0);
  const netRevenue = grossSales - discounts;
  const cogs = activeOrders.reduce(
    (s, o) =>
      s +
      o.items.reduce((is, i) => {
        const unitCost = i.unitCost ?? menuCostMap.get(i.sku) ?? 0;
        return is + unitCost * i.qty;
      }, 0),
    0
  );
  const grossProfit = netRevenue - cogs;
  const totalExpenses = expenses.reduce((s, e) => s + e.amount, 0);
  const netProfit = grossProfit - totalExpenses;
  const outputTax = activeOrders.reduce((s, o) => s + o.tax, 0);
  const inputTax = expenses.reduce((s, e) => s + e.taxAmount, 0);

  const pnlRows = [
    { LineItem: 'Gross Sales', Amount: Number(grossSales.toFixed(2)) },
    { LineItem: 'Less: Discounts & Coupons', Amount: Number((-discounts).toFixed(2)) },
    { LineItem: 'Net Revenue', Amount: Number(netRevenue.toFixed(2)) },
    { LineItem: 'Less: Cost of Goods Sold (COGS)', Amount: Number((-cogs).toFixed(2)) },
    { LineItem: 'Gross Profit', Amount: Number(grossProfit.toFixed(2)) },
    { LineItem: 'Less: Operating Expenses', Amount: Number((-totalExpenses).toFixed(2)) },
    { LineItem: 'Net Profit', Amount: Number(netProfit.toFixed(2)) },
    { LineItem: `${settings.taxLabel} Collected (Output)`, Amount: Number(outputTax.toFixed(2)) },
    { LineItem: `${settings.taxLabel} Paid on Expenses (Input)`, Amount: Number(inputTax.toFixed(2)) },
    { LineItem: `Net ${settings.taxLabel} Payable`, Amount: Number((outputTax - inputTax).toFixed(2)) },
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pnlRows), 'PnL Summary');

  // 8. Shift Close Z-Reports
  const shiftRows = shifts.map((s) => ({
    Date: s.date,
    BSDate: s.bsDate || adToBs(s.date).iso,
    FiscalYear: s.fiscalYear || getBsFiscalYear(s.date),
    ClosedBy: s.openedBy,
    OpeningFloat: s.openingFloat,
    CashSales: s.cashSales,
    CardSales: s.cardSales,
    FonepaySales: s.fonepaySales ?? 0,
    EsewaSales: s.esewaSales ?? 0,
    KhaltiSales: s.khaltiSales ?? 0,
    BankSales: s.bankSales ?? 0,
    KhataIssued: s.khataIssued ?? 0,
    KhataCollected: s.khataCollected ?? 0,
    OnlineSales: s.onlineSales,
    CashExpenses: s.cashExpenses,
    ExpectedCash: s.expectedCash,
    CountedCash: s.countedCash,
    Variance: s.variance,
    Notes: s.notes,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(shiftRows.length > 0 ? shiftRows : [{ Date: '', Variance: 0 }]),
    'Shift Close'
  );

  // 9. Tables
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      tables.map((t) => ({
        Number: t.number,
        Label: t.label,
        Zone: t.zone,
        Seats: t.seats,
        Status: t.status,
      }))
    ),
    'Tables'
  );

  // 10. Coupons
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      coupons.map((c) => ({
        Code: c.code,
        DiscountType: c.discountType,
        Value: c.value,
        MinSubtotal: c.minSubtotal,
        Active: c.active ? 'TRUE' : 'FALSE',
        Description: c.description,
      }))
    ),
    'Coupons'
  );

  // 11. Settings
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet([
      {
        RestaurantName: settings.restaurantName,
        CurrencySymbol: settings.currencySymbol,
        TaxLabel: settings.taxLabel,
        TaxRatePct: Number((settings.taxRate * 100).toFixed(2)),
        Address: settings.address,
        Hours: settings.hours,
        Phone: settings.phone ?? '',
        Email: settings.email ?? '',
        TaxId: settings.taxId ?? '',
      },
    ]),
    'Settings'
  );

  // 12. Suppliers
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      suppliers.length > 0
        ? suppliers.map((s) => ({
            Code: s.code,
            Name: s.name,
            ContactPerson: s.contactPerson,
            Phone: s.phone,
            Email: s.email,
            Category: s.category,
            PaymentTerms: s.paymentTerms,
            TaxId: s.taxId,
            OpeningBalance: Number(s.openingBalance.toFixed(2)),
            Active: s.active ? 'TRUE' : 'FALSE',
            Address: s.address,
          }))
        : [{ Code: '', Name: '', PaymentTerms: 'COD' }]
    ),
    'Suppliers'
  );

  // 13. Purchases (PO)
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      purchases.length > 0
        ? purchases.map((p) => ({
            PONumber: p.poNumber,
            Supplier: p.supplierName,
            OrderDate: p.orderDate,
            ExpectedDate: p.expectedDate,
            Items: p.items.map((i) => `${i.qty} ${i.unit} ${i.ingredient}`).join('; '),
            Subtotal: Number(p.subtotal.toFixed(2)),
            Tax: Number(p.taxAmount.toFixed(2)),
            Total: Number(p.total.toFixed(2)),
            Paid: Number(p.amountPaid.toFixed(2)),
            PaymentStatus: p.paymentStatus,
            Status: p.status,
          }))
        : [{ PONumber: '', Total: 0 }]
    ),
    'Purchases'
  );

  // 14. Customers
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      customers.length > 0
        ? customers.map((c) => ({
            Name: c.name,
            Phone: c.phone,
            Email: c.email,
            Segment: c.segment,
            LoyaltyPoints: c.loyaltyPoints,
            TotalOrders: c.totalOrders,
            TotalSpent: Number(c.totalSpent.toFixed(2)),
            LastOrderDate: c.lastOrderDate ?? '',
            Address: c.address,
          }))
        : [{ Name: '', Segment: 'Regular', TotalSpent: 0 }]
    ),
    'Customers'
  );

  // 15. Sales Invoices
  const prefix = settings.invoicePrefix || 'INV-';
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      orders.length > 0
        ? orders.map((o) => ({
            InvoiceNo: o.fiscalInvoiceNo || `${prefix}${o.orderNumber}`,
            FiscalYear: o.fiscalYear || getBsFiscalYear(o.createdAt),
            BSDate: o.bsDate || adToBs(o.createdAt).iso,
            Date: o.createdAt.toISOString().slice(0, 10),
            Customer: o.customerName || 'Walk-in Guest',
            CustomerPAN: o.customerPan || '',
            InvoiceType: o.invoiceType || 'tax_invoice',
            Channel: o.source,
            DeliveryChannel: o.deliveryChannel || 'direct',
            PaymentMethod: o.paymentMethod,
            WalletRef: o.walletRef || '',
            PaymentStatus: o.paymentStatus,
            Subtotal: Number(o.subtotal.toFixed(2)),
            Discount: Number(o.discount.toFixed(2)),
            TaxableAmount: Number((o.taxableAmount ?? Math.max(0, o.subtotal - o.discount)).toFixed(2)),
            ExemptAmount: Number((o.exemptAmount ?? 0).toFixed(2)),
            Tax: Number(o.tax.toFixed(2)),
            Tip: Number((o.tip ?? 0).toFixed(2)),
            Total: Number(o.total.toFixed(2)),
            PrintCount: o.printCount ?? 1,
          }))
        : [{ InvoiceNo: '', Total: 0 }]
    ),
    'Sales'
  );

  // 16. IRD Sales Register (विक्री खाता)
  const irdSalesRows = orders
    .filter((o) => o.status !== 'cancelled')
    .map((o) => ({
      BSDate: o.bsDate || adToBs(o.createdAt).iso,
      ADDate: o.createdAt.toISOString().slice(0, 10),
      FiscalYear: o.fiscalYear || getBsFiscalYear(o.createdAt),
      InvoiceNo: o.fiscalInvoiceNo || `${prefix}${o.orderNumber}`,
      InvoiceType: o.invoiceType || 'tax_invoice',
      BuyerName: o.customerName || 'Walk-in Guest',
      BuyerPAN: o.customerPan || '',
      TotalSales: Number(o.total.toFixed(2)),
      ExemptSales: Number((o.exemptAmount ?? 0).toFixed(2)),
      TaxableSales: Number((o.taxableAmount ?? (o.tax > 0 ? Math.max(0, o.subtotal - o.discount) : 0)).toFixed(2)),
      VAT13Pct: Number(o.tax.toFixed(2)),
      PaymentMethod: o.paymentMethod,
      DeliveryChannel: o.deliveryChannel || 'direct',
      Status: o.cbmsStatus || 'local_ready',
    }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(irdSalesRows.length > 0 ? irdSalesRows : [{ BSDate: '', InvoiceNo: '', TotalSales: 0 }]),
    'IRD Sales Register'
  );

  // 17. IRD Purchase Register (खरिद खाता)
  const irdPurchaseRows = [
    ...purchases
      .filter((p) => p.status !== 'cancelled')
      .map((p) => ({
        BSDate: p.bsDate || adToBs(p.orderDate || p.createdAt).iso,
        ADDate: p.orderDate || p.createdAt.toISOString().slice(0, 10),
        SupplierBillNo: p.vendorBillNo || p.poNumber,
        SupplierName: p.supplierName,
        SupplierPAN: p.supplierPan || '',
        TotalPurchase: Number(p.total.toFixed(2)),
        ExemptPurchase: Number((p.exemptAmount ?? (p.taxAmount <= 0 ? p.subtotal : 0)).toFixed(2)),
        TaxablePurchase: Number((p.taxAmount > 0 ? p.subtotal : 0).toFixed(2)),
        VAT13Pct: Number(p.taxAmount.toFixed(2)),
        Source: 'Purchase Order',
      })),
    ...expenses.map((e) => ({
      BSDate: e.bsDate || adToBs(e.date).iso,
      ADDate: e.date,
      SupplierBillNo: e.billNo || e.reference || '',
      SupplierName: e.vendor,
      SupplierPAN: e.vendorPan || '',
      TotalPurchase: Number(e.amount.toFixed(2)),
      ExemptPurchase: Number((e.exemptAmount ?? (e.taxAmount <= 0 ? e.amount : 0)).toFixed(2)),
      TaxablePurchase: Number((e.taxAmount > 0 ? Math.max(0, e.amount - e.taxAmount) : 0).toFixed(2)),
      VAT13Pct: Number(e.taxAmount.toFixed(2)),
      Source: `Expense (${e.category})`,
    })),
  ].sort((a, b) => a.ADDate.localeCompare(b.ADDate));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      irdPurchaseRows.length > 0 ? irdPurchaseRows : [{ BSDate: '', SupplierBillNo: '', TotalPurchase: 0 }]
    ),
    'IRD Purchase Register'
  );

  // 18. Credit Notes
  const cnRows = creditNotes.map((cn) => ({
    CreditNoteNo: cn.creditNoteNo,
    FiscalYear: cn.fiscalYear,
    BSDate: cn.bsDate,
    ADDate: cn.adDate,
    OriginalInvoiceNo: cn.originalInvoiceNo,
    Customer: cn.customerName,
    PAN: cn.customerPan || '',
    Reason: cn.reason,
    Taxable: Number(cn.taxableAmount.toFixed(2)),
    Exempt: Number(cn.exemptAmount.toFixed(2)),
    VAT: Number(cn.vatAmount.toFixed(2)),
    Total: Number(cn.total.toFixed(2)),
    IssuedBy: cn.issuedBy,
    CBMSStatus: cn.cbmsStatus,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(cnRows.length > 0 ? cnRows : [{ CreditNoteNo: '', Total: 0 }]),
    'Credit Notes'
  );

  // 19. Wastage Logs
  const wastageRows = wastageLogs.map((w) => ({
    BSDate: w.bsDate,
    ADDate: w.adDate,
    IngredientSKU: w.ingredientSku,
    Ingredient: w.ingredientName,
    Qty: w.qty,
    Unit: w.unit,
    UnitCost: Number(w.unitCost.toFixed(2)),
    TotalLoss: Number(w.totalCost.toFixed(2)),
    Reason: w.reason,
    LoggedBy: w.loggedBy,
    Notes: w.notes || '',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(wastageRows.length > 0 ? wastageRows : [{ BSDate: '', Ingredient: '', TotalLoss: 0 }]),
    'Wastage'
  );

  // 20. Audit Log
  const auditRows = auditLogs.map((a) => ({
    Timestamp: a.createdAt.toISOString(),
    Action: a.action,
    Actor: a.actor,
    Details: a.details,
    BranchId: a.branchId || 'MAIN',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(auditRows.length > 0 ? auditRows : [{ Timestamp: '', Action: '', Details: '' }]),
    'Audit Log'
  );

  // 21. Staff Payroll (Attendance & Advances)
  const payrollRows = [
    ...staffAttendance.map((a) => ({
      RecordType: 'Attendance',
      BSDate: a.bsDate,
      ADDate: a.date,
      Staff: a.staffName,
      Email: a.staffEmail,
      Status: a.status,
      ClockIn: a.clockIn || '',
      ClockOut: a.clockOut || '',
      Amount: 0,
      Notes: '',
    })),
    ...staffAdvances.map((adv) => ({
      RecordType: adv.type,
      BSDate: adv.bsDate,
      ADDate: adv.date,
      Staff: adv.staffName,
      Email: adv.staffEmail,
      Status: 'recorded',
      ClockIn: '',
      ClockOut: '',
      Amount: Number(adv.amount.toFixed(2)),
      Notes: adv.notes || '',
    })),
  ];
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(payrollRows.length > 0 ? payrollRows : [{ RecordType: '', Staff: '', Amount: 0 }]),
    'Staff Payroll'
  );

  // 22. Branches
  const branchRows = branches.map((b) => ({
    Code: b.code,
    Name: b.name,
    Address: b.address,
    Phone: b.phone,
    Active: b.active ? 'TRUE' : 'FALSE',
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(branchRows.length > 0 ? branchRows : [{ Code: 'JHM', Name: 'Main', Active: 'TRUE' }]),
    'Branches'
  );

  // 23–29. Hotel PMS Worksheets (included when hotel mode is enabled or data provided)
  if (settings.propertyMode !== 'restaurant' || rooms.length > 0 || hotelReservations.length > 0) {
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        roomTypes.length > 0
          ? roomTypes.map((rt) => ({
              Code: rt.code,
              Name: rt.name,
              NameNp: rt.nameNp || '',
              BaseRateNPR: rt.baseRateNpr,
              ExtraBedRate: rt.extraBedRate,
              MaxAdults: rt.maxAdults,
              MaxChildren: rt.maxChildren,
              CPAddon: rt.cpAddon,
              MAPAddon: rt.mapAddon,
              APAddon: rt.apAddon,
              Amenities: rt.amenities,
            }))
          : [{ Code: '', Name: '', BaseRateNPR: 0 }]
      ),
      'Hotel Room Types'
    );

    const rtMap = new Map(roomTypes.map((rt) => [rt.id, rt.name]));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        rooms.length > 0
          ? rooms.map((r) => ({
              RoomNumber: r.roomNumber,
              Floor: r.floor,
              Wing: r.wing,
              RoomType: rtMap.get(r.roomTypeId) || r.roomTypeId,
              Status: r.status,
              AssignedHousekeeper: r.assignedStaffName || '',
              MaintenanceNote: r.maintenanceNote || '',
            }))
          : [{ RoomNumber: '', Status: 'clean' }]
      ),
      'Hotel Rooms'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        hotelReservations.length > 0
          ? hotelReservations.map((res) => ({
              ReservationNo: res.reservationNo,
              RoomNumber: res.roomNumber,
              GuestName: res.guestName,
              Phone: res.guestPhone,
              Nationality: res.nationality,
              ForeignGuest: res.isForeign ? 'TRUE' : 'FALSE',
              Source: res.source,
              MealPlan: res.mealPlan,
              CheckIn: res.checkInDate,
              CheckOut: res.checkOutDate,
              Adults: res.adults,
              Children: res.children,
              NightlyRateNPR: res.nightlyRateNpr,
              AdvancePaid: res.advancePaid,
              Currency: res.currency,
              CommissionPct: res.commissionPct,
              Status: res.status,
              InvoiceNo: res.invoiceNo || '',
            }))
          : [{ ReservationNo: '', GuestName: '', Status: '' }]
      ),
      'Hotel Reservations'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        folioItems.length > 0
          ? folioItems.map((f) => ({
              RoomNumber: f.roomNumber,
              ReservationId: f.reservationId,
              Bucket: f.folioBucket,
              Category: f.category,
              Description: f.description,
              Qty: f.qty,
              UnitPrice: f.unitPrice,
              AmountNPR: f.amountNpr,
              Voided: f.voided ? 'TRUE' : 'FALSE',
              PostedBy: f.postedBy,
              Timestamp: f.createdAt.toISOString(),
            }))
          : [{ RoomNumber: '', Description: '', AmountNPR: 0 }]
      ),
      'Hotel Folios'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        nightAudits.length > 0
          ? nightAudits.map((na) => ({
              BusinessDateAD: na.businessDateAd,
              BusinessDateBS: na.businessDateBs,
              FiscalYear: na.fiscalYear,
              TotalRooms: na.totalRooms,
              OccupiedRooms: na.occupiedRooms,
              OccupancyPct: na.occupancyPct,
              ADR: na.adr,
              RevPAR: na.revpar,
              RoomRevenueNPR: na.roomRevenue,
              FBRevenueNPR: na.fbRevenue,
              BreakfastPax: na.breakfastPax,
              LunchPax: na.lunchPax,
              DinnerPax: na.dinnerPax,
              ClosedBy: na.closedBy,
            }))
          : [{ BusinessDateAD: '', OccupancyPct: 0, RevPAR: 0 }]
      ),
      'Hotel Night Audits'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        banquets.length > 0
          ? banquets.map((b) => ({
              BookingNo: b.bookingNo,
              Hall: b.hallName,
              Event: b.eventTitle,
              Client: b.clientName,
              Phone: b.clientPhone,
              DateAD: b.eventDateAd,
              DateBS: b.eventDateBs,
              Slot: b.slot,
              Pax: b.pax,
              PlateRate: b.plateRate,
              HallHire: b.hallHireFee,
              AVCharges: b.avCharges,
              AdvancePaid: b.advancePaid,
              TotalAmount: b.totalAmount,
              Status: b.status,
            }))
          : [{ BookingNo: '', Event: '', TotalAmount: 0 }]
      ),
      'Hotel Banquets'
    );

    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        guestKyc.length > 0
          ? guestKyc.map((k) => ({
              RoomNumber: k.roomNumber,
              FullName: k.fullName,
              Nationality: k.nationality,
              ForeignGuest: k.isForeign ? 'TRUE' : 'FALSE',
              IDType: k.idType,
              IDNumber: k.idNumber,
              VisaNo: k.visaNumber || '',
              EntryPort: k.entryPort || '',
              CheckIn: k.checkInDate,
              CheckOut: k.checkOutDate,
              ComingFrom: k.comingFrom || '',
              GoingTo: k.goingTo || '',
              Purpose: k.purpose || '',
            }))
          : [{ RoomNumber: '', FullName: '', IDNumber: '' }]
      ),
      'Hotel KYC Register'
    );
  }

  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, fileName || `greenleaf-bistro-full-workbook-${dateStamp}.xlsx`);
}

export function exportReorderSheet(inventory: InventoryItem[]) {
  const lowItems = inventory.filter((i) => i.onHand <= i.reorderLevel);
  const rows = lowItems.map((i) => {
    const suggestedQty = Math.max(1, Number((i.reorderLevel * 2 - i.onHand).toFixed(2)));
    return {
      SKU: i.sku,
      Ingredient: i.ingredient,
      Supplier: i.supplier,
      Unit: i.unit,
      OnHand: i.onHand,
      ReorderLevel: i.reorderLevel,
      SuggestedOrderQty: suggestedQty,
      UnitCost: Number(i.unitCost.toFixed(2)),
      EstLineCost: Number((suggestedQty * i.unitCost).toFixed(2)),
    };
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      rows.length > 0
        ? rows
        : [{ SKU: '', Ingredient: 'All stock levels are healthy', SuggestedOrderQty: 0 }]
    ),
    'Supplier Reorder'
  );
  const dateStamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `greenleaf-supplier-reorder-${dateStamp}.xlsx`);
}

function asBool(val: unknown): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '').trim().toLowerCase();
  return !['false', '0', 'no', 'n', 'off', 'unavailable'].includes(s);
}

function asNum(val: unknown, fallback = 0): number {
  const n = Number(String(val ?? '').replace(/[$,%\s,]/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export async function parseRestaurantWorkbook(file: File): Promise<ImportedWorkbookPreview> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const warnings: string[] = [];
  const menu: MenuItem[] = [];
  const modifiers: ModifierOption[] = [];
  const inventory: InventoryItem[] = [];
  const recipes: RecipeMapping[] = [];
  const expenses: ExpenseEntry[] = [];
  const tables: DiningTable[] = [];
  const coupons: CouponCode[] = [];
  const suppliers: Supplier[] = [];
  const customers: CustomerRecord[] = [];

  const menuSheet = wb.SheetNames.find((n) => n.toLowerCase() === 'menu' || n.toLowerCase().includes('menu'));
  if (menuSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[menuSheet], { defval: '' });
    rows.forEach((row, idx) => {
      const skuRaw = String(row.SKU ?? row.sku ?? '').trim();
      const nameRaw = String(row.Name ?? row.name ?? '').trim();
      if (!skuRaw || !nameRaw) {
        warnings.push(`Menu row ${idx + 2}: skipped (missing SKU or Name).`);
        return;
      }
      const sku = sanitizeId(skuRaw);
      const rawCat = String(row.Category ?? row.category ?? 'Brunch').trim() as MenuCategory;
      const category: MenuCategory = MENU_CATEGORIES.includes(rawCat) ? rawCat : 'Brunch';
      const rawStation = String(row.Station ?? row.station ?? 'Hot Kitchen').trim() as KitchenStation;
      const station: KitchenStation = KITCHEN_STATIONS.includes(rawStation) ? rawStation : 'Hot Kitchen';
      menu.push({
        id: sku,
        sku,
        name: nameRaw.slice(0, 80),
        category,
        station,
        price: asNum(row.Price ?? row.price, 0),
        cost: asNum(row.Cost ?? row.cost, 0),
        stockQty: Math.round(asNum(row.StockQty ?? row.stockQty ?? row.Stock, 0)),
        available: asBool(row.Available ?? row.available ?? true),
        prepMinutes: Math.max(1, Math.round(asNum(row.PrepMinutes ?? row.prepMinutes, 5))),
        description: String(row.Description ?? row.description ?? '').slice(0, 240),
        imageUrl: String(row.ImageUrl ?? row.imageUrl ?? '').slice(0, 240),
      });
    });
  }

  const modSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('modif'));
  if (modSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[modSheet], { defval: '' });
    rows.forEach((row) => {
      const codeRaw = String(row.Code ?? row.code ?? '').trim();
      const nameRaw = String(row.Name ?? row.name ?? '').trim();
      if (!codeRaw || !nameRaw) return;
      const code = sanitizeId(codeRaw);
      const selRaw = String(row.SelectionType ?? row.selectionType ?? 'multi').toLowerCase();
      modifiers.push({
        id: code,
        code,
        group: String(row.Group ?? row.group ?? 'Add-Ons').slice(0, 40),
        name: nameRaw.slice(0, 60),
        priceDelta: asNum(row.PriceDelta ?? row.priceDelta, 0),
        costDelta: asNum(row.CostDelta ?? row.costDelta, 0),
        selectionType: selRaw === 'single' ? 'single' : 'multi',
        categories: String(row.Categories ?? row.categories ?? 'All').slice(0, 140),
        available: asBool(row.Available ?? row.available ?? true),
      });
    });
  }

  const invSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('inv'));
  if (invSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[invSheet], { defval: '' });
    rows.forEach((row, idx) => {
      const skuRaw = String(row.SKU ?? row.sku ?? '').trim();
      const nameRaw = String(row.Ingredient ?? row.ingredient ?? '').trim();
      if (!skuRaw || !nameRaw) {
        warnings.push(`Inventory row ${idx + 2}: skipped (missing SKU or Ingredient).`);
        return;
      }
      const sku = sanitizeId(skuRaw);
      inventory.push({
        id: sku,
        sku,
        ingredient: nameRaw.slice(0, 80),
        category: String(row.Category ?? row.category ?? 'Pantry').slice(0, 40) || 'Pantry',
        unit: String(row.Unit ?? row.unit ?? 'pcs').slice(0, 20) || 'pcs',
        onHand: asNum(row.OnHand ?? row.onHand, 0),
        reorderLevel: asNum(row.ReorderLevel ?? row.reorderLevel, 0),
        unitCost: asNum(row.UnitCost ?? row.unitCost, 0),
        supplier: String(row.Supplier ?? row.supplier ?? 'Local Supplier').slice(0, 80) || 'Local Supplier',
      });
    });
  }

  const rcpSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('recip'));
  if (rcpSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[rcpSheet], { defval: '' });
    rows.forEach((row, idx) => {
      const menuSku = sanitizeId(String(row.MenuSKU ?? row.menuSku ?? ''));
      const ingredientSku = sanitizeId(String(row.IngredientSKU ?? row.ingredientSku ?? ''));
      if (!menuSku || !ingredientSku) return;
      recipes.push({
        id: `RCP_${menuSku}_${ingredientSku}`.slice(0, 64),
        menuSku,
        ingredientSku,
        qtyPerServing: asNum(row.QtyPerServing ?? row.qtyPerServing, idx >= 0 ? 1 : 1),
      });
    });
  }

  const expSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('exp'));
  if (expSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[expSheet], { defval: '' });
    rows.forEach((row, idx) => {
      const vendor = String(row.Vendor ?? row.vendor ?? '').trim();
      if (!vendor) return;
      const rawCat = String(row.Category ?? row.category ?? 'Other').trim() as ExpenseCategory;
      const category: ExpenseCategory = EXPENSE_CATEGORIES.includes(rawCat) ? rawCat : 'Other';
      const rawPay = String(row.PaymentMethod ?? row.paymentMethod ?? 'cash').toLowerCase();
      expenses.push({
        id: `EXP_IMP_${idx + 1}`,
        date: String(row.Date ?? new Date().toISOString().slice(0, 10)).slice(0, 20),
        category,
        vendor: vendor.slice(0, 80),
        description: String(row.Description ?? '').slice(0, 160),
        amount: asNum(row.Amount ?? row.amount, 0),
        taxAmount: asNum(row.TaxAmount ?? row.taxAmount, 0),
        paymentMethod: rawPay === 'card' || rawPay === 'bank' ? rawPay : 'cash',
        reference: String(row.Reference ?? '').slice(0, 40),
      });
    });
  }

  const tblSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('table'));
  if (tblSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[tblSheet], { defval: '' });
    rows.forEach((row, idx) => {
      const num = Math.round(asNum(row.Number ?? row.number, 0));
      if (!num || num > 200) {
        warnings.push(`Tables row ${idx + 2}: skipped (invalid table number).`);
        return;
      }
      const rawZone = String(row.Zone ?? row.zone ?? 'Main Floor').trim() as TableZone;
      const zone: TableZone = TABLE_ZONES.includes(rawZone) ? rawZone : 'Main Floor';
      const rawStatus = String(row.Status ?? row.status ?? 'available').trim().toLowerCase() as TableStatus;
      const status: TableStatus = ['available', 'occupied', 'billing', 'reserved'].includes(rawStatus)
        ? rawStatus
        : 'available';
      tables.push({
        id: `TBL_${String(num).padStart(2, '0')}`,
        number: num,
        label: String(row.Label ?? row.label ?? `Table ${String(num).padStart(2, '0')}`).slice(0, 40),
        zone,
        seats: Math.max(1, Math.min(30, Math.round(asNum(row.Seats ?? row.seats, 4)))),
        status,
      });
    });
  }

  const cpnSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('coupon'));
  if (cpnSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[cpnSheet], { defval: '' });
    rows.forEach((row) => {
      const code = sanitizeId(String(row.Code ?? row.code ?? ''));
      if (!code) return;
      const t = String(row.DiscountType ?? row.discountType ?? 'percent').toLowerCase();
      coupons.push({
        id: `CPN_${code}`,
        code,
        discountType: t === 'fixed' ? 'fixed' : 'percent',
        value: asNum(row.Value ?? row.value, 0),
        minSubtotal: asNum(row.MinSubtotal ?? row.minSubtotal, 0),
        active: asBool(row.Active ?? row.active ?? true),
        description: String(row.Description ?? '').slice(0, 120),
      });
    });
  }

  const supSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('suppli'));
  if (supSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[supSheet], { defval: '' });
    rows.forEach((row, idx) => {
      const name = String(row.Name ?? row.name ?? '').trim();
      if (!name) return;
      const code = sanitizeId(String(row.Code ?? row.code ?? `SUP_${idx + 1}`));
      const rawTerms = String(row.PaymentTerms ?? row.paymentTerms ?? 'Net 7').trim() as SupplierPaymentTerms;
      suppliers.push({
        id: code,
        code,
        name: name.slice(0, 80),
        contactPerson: String(row.ContactPerson ?? '').slice(0, 80),
        phone: String(row.Phone ?? '').slice(0, 32),
        email: String(row.Email ?? '').slice(0, 120),
        address: String(row.Address ?? '').slice(0, 180),
        category: String(row.Category ?? 'Produce').slice(0, 40) || 'Produce',
        taxId: String(row.TaxId ?? '').slice(0, 40),
        paymentTerms: PAYMENT_TERMS_LIST.includes(rawTerms) ? rawTerms : 'Net 7',
        openingBalance: asNum(row.OpeningBalance ?? 0, 0),
        active: asBool(row.Active ?? true),
        notes: '',
      });
    });
  }

  const cusSheet = wb.SheetNames.find((n) => n.toLowerCase().includes('custom'));
  if (cusSheet) {
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[cusSheet], { defval: '' });
    rows.forEach((row, idx) => {
      const name = String(row.Name ?? row.name ?? '').trim();
      if (!name) return;
      const rawSeg = String(row.Segment ?? 'Regular').trim() as CustomerSegment;
      customers.push({
        id: sanitizeId(`CUS_${name}_${idx}`),
        name: name.slice(0, 80),
        phone: String(row.Phone ?? '').slice(0, 32),
        email: String(row.Email ?? '').slice(0, 120),
        address: String(row.Address ?? '').slice(0, 180),
        segment: CUSTOMER_SEGMENTS.includes(rawSeg) ? rawSeg : 'Regular',
        loyaltyPoints: asNum(row.LoyaltyPoints ?? 0, 0),
        totalOrders: asNum(row.TotalOrders ?? 0, 0),
        totalSpent: asNum(row.TotalSpent ?? 0, 0),
        lastOrderDate: String(row.LastOrderDate ?? '').slice(0, 30),
        notes: '',
      });
    });
  }

  return {
    fileName: file.name,
    menu,
    modifiers,
    inventory,
    recipes,
    expenses,
    tables,
    coupons,
    suppliers,
    customers,
    warnings,
    sheetNames: wb.SheetNames,
  };
}
