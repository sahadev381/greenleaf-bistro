/**
 * Nepal-first localization helpers:
 * - Pure TypeScript Bikram Sambat (BS) <-> AD calendar conversion (2070-2090 BS)
 * - Shrawan-Ashadh Nepali Fiscal Year calculator
 * - Lakh/Crore NPR formatting (e.g., रू 1,25,000.00)
 * - PAN vs 13% VAT (tax-inclusive / tax-exclusive) calculation engine
 * - Supreme Court compliant service charge guard (default disabled)
 */

export const NEPAL_FISCAL_LIMITS = {
  ABBREVIATED_TAX_INVOICE_LIMIT: 10000,
  VAT_RATE_STANDARD: 0.13,
  TRANSPORT_DELIVERY_VAT_RATE: 0.05,
  COMMISSION_VAT_RATE: 0.13,
} as const;

export const BS_MONTH_NAMES = [
  'Baishakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
] as const;

export const BS_MONTH_NAMES_NP = [
  'बैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कार्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
] as const;

/**
 * Standard Panchanga month lengths for BS 2070–2090 (12 months per year).
 * Anchored at BS 2070-01-01 = AD 2013-04-14 (verified: 2026-12-22 = 2083-09-07 Poush 7).
 */
const BS_MONTH_DAYS: Record<number, readonly number[]> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30], // 365
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30], // 365
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31], // 366
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 366
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30], // 365
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31], // 366
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365 (2083-01-01 = 2026-04-14, 2083-09-07 = 2026-12-22)
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31], // 366
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 30], // 365
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
  2087: [31, 31, 32, 31, 31, 31, 30, 29, 30, 30, 29, 30], // 365
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31], // 366
  2089: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 30], // 365
  2090: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30], // 365
};

const ANCHOR_AD_UTC = Date.UTC(2013, 3, 14); // 2013-04-14 = BS 2070-01-01
const ANCHOR_BS_YEAR = 2070;

export interface BsDate {
  year: number;
  month: number; // 1-12
  day: number; // 1-32
  monthName: string;
  monthNameNp: string;
  iso: string; // e.g., 2083-09-07
  display: string; // e.g., Poush 7, 2083
  displayNp: string; // e.g., 2083 पुस 7
}

export function adToBs(input: Date | string): BsDate {
  const d = typeof input === 'string' ? new Date(input.includes('T') ? input : `${input}T00:00:00Z`) : input;
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const targetUtc = Date.UTC(safe.getFullYear(), safe.getMonth(), safe.getDate());
  let diffDays = Math.floor((targetUtc - ANCHOR_AD_UTC) / 86400000);

  let bsYear = ANCHOR_BS_YEAR;
  let bsMonth = 0; // 0-indexed
  let bsDay = 1;

  if (diffDays >= 0) {
    while (BS_MONTH_DAYS[bsYear]) {
      const daysInMonth = BS_MONTH_DAYS[bsYear][bsMonth];
      if (diffDays < daysInMonth) {
        bsDay = diffDays + 1;
        break;
      }
      diffDays -= daysInMonth;
      bsMonth += 1;
      if (bsMonth === 12) {
        bsMonth = 0;
        bsYear += 1;
      }
    }
  }

  const m = bsMonth + 1;
  const monthName = BS_MONTH_NAMES[bsMonth] || 'Baishakh';
  const monthNameNp = BS_MONTH_NAMES_NP[bsMonth] || 'बैशाख';
  return {
    year: bsYear,
    month: m,
    day: bsDay,
    monthName,
    monthNameNp,
    iso: `${bsYear}-${String(m).padStart(2, '0')}-${String(bsDay).padStart(2, '0')}`,
    display: `${monthName} ${bsDay}, ${bsYear}`,
    displayNp: `${bsYear} ${monthNameNp} ${bsDay}`,
  };
}

/**
 * Nepal fiscal year runs Shrawan 1 (month 4) through Ashadh end (month 3 next year).
 * Example: Poush 7, 2083 -> "2083/84". Baishakh 1, 2083 -> "2082/83".
 */
export function getBsFiscalYear(input: Date | string = new Date()): string {
  const bs = adToBs(input);
  if (bs.month >= 4) {
    const nextShort = String((bs.year + 1) % 100).padStart(2, '0');
    return `${bs.year}/${nextShort}`;
  }
  const prevYear = bs.year - 1;
  const curShort = String(bs.year % 100).padStart(2, '0');
  return `${prevYear}/${curShort}`;
}

/** Returns BS months ordered for Nepal fiscal year reporting (Shrawan -> Ashadh). */
export function getFiscalMonthOptions(): Array<{ month: number; label: string; labelNp: string }> {
  const order = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
  return order.map((m) => ({
    month: m,
    label: BS_MONTH_NAMES[m - 1],
    labelNp: BS_MONTH_NAMES_NP[m - 1],
  }));
}

export function getNextVatReturnMonthLabel(bsMonth: number): string {
  const nextMonth = bsMonth === 12 ? 1 : bsMonth + 1;
  return `25th ${BS_MONTH_NAMES[nextMonth - 1]}`;
}

export function formatNepaliNumber(value: number, useLakhGrouping = true): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < 0 ? '-' : '';
  const abs = Math.abs(safe);
  const fixed = abs.toFixed(2);
  const [intPart, decPart] = fixed.split('.');

  if (!useLakhGrouping || intPart.length <= 3) {
    return `${sign}${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${decPart}`;
  }
  const last3 = intPart.slice(-3);
  const rest = intPart.slice(0, -3);
  const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${sign}${groupedRest},${last3}.${decPart}`;
}

export function isValidPanNumber(pan: string): boolean {
  return /^\d{9}$/.test(pan.trim());
}

export function buildFiscalInvoiceNo(prefix: string, fiscalYear: string, seq: number): string {
  const cleanPrefix = (prefix || 'INV-').trim().toUpperCase();
  const normalizedPrefix = cleanPrefix.endsWith('-') ? cleanPrefix : `${cleanPrefix}-`;
  return `${normalizedPrefix}${fiscalYear}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function buildCreditNoteNo(fiscalYear: string, seq: number): string {
  return `CN-${fiscalYear}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function computeNepalTotals(params: {
  subtotal: number;
  discount: number;
  tip?: number;
  taxRate: number;
  taxRegMode?: 'pan' | 'vat';
  taxInclusive?: boolean;
  serviceChargeEnabled?: boolean;
  serviceChargeRate?: number;
}): {
  netBeforeTax: number;
  serviceCharge: number;
  taxableAmount: number;
  exemptAmount: number;
  vatAmount: number;
  total: number;
} {
  const {
    subtotal,
    discount,
    tip = 0,
    taxRate,
    taxRegMode = 'vat',
    taxInclusive = false,
    serviceChargeEnabled = false,
    serviceChargeRate = 0,
  } = params;

  const netAfterDiscount = Math.max(0, subtotal - discount);
  const serviceCharge =
    serviceChargeEnabled && serviceChargeRate > 0
      ? Number((netAfterDiscount * serviceChargeRate).toFixed(2))
      : 0;
  const grossBase = netAfterDiscount + serviceCharge;

  if (taxRegMode === 'pan' || taxRate <= 0) {
    return {
      netBeforeTax: Number(netAfterDiscount.toFixed(2)),
      serviceCharge,
      taxableAmount: 0,
      exemptAmount: Number(grossBase.toFixed(2)),
      vatAmount: 0,
      total: Number((grossBase + tip).toFixed(2)),
    };
  }

  if (taxInclusive) {
    const taxableAmount = Number(((grossBase * 100) / (100 + taxRate * 100)).toFixed(2));
    const vatAmount = Number((grossBase - taxableAmount).toFixed(2));
    return {
      netBeforeTax: taxableAmount,
      serviceCharge,
      taxableAmount,
      exemptAmount: 0,
      vatAmount,
      total: Number((grossBase + tip).toFixed(2)),
    };
  }

  const vatAmount = Number((grossBase * taxRate).toFixed(2));
  return {
    netBeforeTax: Number(grossBase.toFixed(2)),
    serviceCharge,
    taxableAmount: Number(grossBase.toFixed(2)),
    exemptAmount: 0,
    vatAmount,
    total: Number((grossBase + vatAmount + tip).toFixed(2)),
  };
}

export function buildAggregatorBreakdown(
  grossFoodSales: number,
  commissionRatePct: number
): {
  gross: number;
  commission: number;
  commissionVat: number;
  deliveryVat5Est: number;
  netPayout: number;
} {
  const gross = Number(grossFoodSales.toFixed(2));
  const commission = Number(((gross * commissionRatePct) / 100).toFixed(2));
  const commissionVat = Number((commission * NEPAL_FISCAL_LIMITS.COMMISSION_VAT_RATE).toFixed(2));
  const deliveryVat5Est = 0; // Transport VAT (5%) is pass-through on rider fee billed separately by platform
  const netPayout = Number((gross - commission - commissionVat).toFixed(2));
  return { gross, commission, commissionVat, deliveryVat5Est, netPayout };
}

export const NEPAL_SAMPLE_DISHES_HINT = [
  'Buff Steam Momo',
  'Himalayan Pour-Over',
  'Masala Chiya',
  'Sel Roti Platter',
];

export const NEPAL_PRESET_SETTINGS = {
  countryPreset: 'NP' as const,
  currencySymbol: 'रू ',
  currencyFormat: 'nepali' as const,
  taxLabel: 'VAT',
  taxRate: 0.13,
  taxRegMode: 'vat' as const,
  taxInclusive: true,
  allowAbbreviatedInvoice: true,
  serviceChargeEnabled: false,
  serviceChargeRate: 0,
  showBsDates: true,
  fiscalYear: getBsFiscalYear(),
  invoicePrefix: 'INV-',
  poPrefix: 'PO-',
  voiceLang: 'ne-NP' as const,
  receiptFooter: 'धन्यवाद! Thank you for dining with us. Please keep this invoice for your records.',
  foodmanduCommissionPct: 20,
  pathaoCommissionPct: 18,
};

/**
 * Converts a numeric NPR amount to words using Nepali/South Asian grouping (Thousand, Lakh, Crore).
 */
export function numberToWordsNpr(amount: number): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const rupees = Math.floor(safe);
  const paisa = Math.round((safe - rupees) * 100);

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen',
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigit = (n: number): string => {
    if (n === 0) return '';
    if (n < 20) return ones[n];
    return `${tens[Math.floor(n / 10)]}${n % 10 ? ` ${ones[n % 10]}` : ''}`;
  };

  const threeDigit = (n: number): string => {
    const h = Math.floor(n / 100);
    const rem = n % 100;
    const parts: string[] = [];
    if (h > 0) parts.push(`${ones[h]} Hundred`);
    if (rem > 0) parts.push(twoDigit(rem));
    return parts.join(' ');
  };

  if (rupees === 0 && paisa === 0) return 'Zero Rupees Only';

  const parts: string[] = [];
  let rem = rupees;
  const crore = Math.floor(rem / 10000000);
  rem %= 10000000;
  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  const thousand = Math.floor(rem / 1000);
  rem %= 1000;

  if (crore > 0) parts.push(`${twoDigit(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigit(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigit(thousand)} Thousand`);
  if (rem > 0) parts.push(threeDigit(rem));

  let result = parts.length > 0 ? `${parts.join(' ')} Rupees` : '';
  if (paisa > 0) {
    result = result ? `${result} and ${twoDigit(paisa)} Paisa` : `${twoDigit(paisa)} Paisa`;
  }
  return `${result} Only`;
}

/**
 * Escapes and formats a standard auto-connect Wi-Fi QR code payload.
 */
export function buildWifiQrPayload(
  ssid: string,
  password = '',
  encryption: 'WPA' | 'WEP' | 'nopass' = 'WPA'
): string {
  const esc = (v: string) => v.replace(/([\\;,:"])/g, '\\$1');
  const cleanSsid = ssid.trim();
  if (!cleanSsid) return '';
  const enc = encryption === 'nopass' || !password ? 'nopass' : encryption;
  const pwPart = enc === 'nopass' ? '' : `P:${esc(password)};`;
  return `WIFI:T:${enc};S:${esc(cleanSsid)};${pwPart};`;
}

