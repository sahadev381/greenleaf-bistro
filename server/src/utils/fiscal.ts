/**
 * Bikram Sambat calendar + Nepal fiscal year (Shrawan–Ashadh) helpers.
 * Mirrors src/utils/nepal.ts on the web client so the server is the authority
 * for fiscal-year keys used by document sequences.
 */

const BS_MONTH_DAYS: Record<number, readonly number[]> = {
  2070: [31, 31, 31, 32, 31, 31, 29, 30, 30, 29, 30, 30],
  2071: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2072: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2073: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2074: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2075: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2076: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2077: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2078: [31, 31, 31, 32, 31, 31, 30, 29, 30, 29, 30, 30],
  2079: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 31],
  2082: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2083: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2084: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2085: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 30],
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2087: [31, 31, 32, 31, 31, 31, 30, 29, 30, 30, 29, 30],
  2088: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2089: [31, 32, 31, 32, 31, 30, 30, 30, 29, 30, 29, 30],
  2090: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
};

const ANCHOR_AD_UTC = Date.UTC(2013, 3, 14); // 2013-04-14 = BS 2070-01-01
const ANCHOR_BS_YEAR = 2070;

export function adToBsMonth(input: Date | string): { year: number; month: number; day: number } {
  const d = typeof input === 'string' ? new Date(input.includes('T') ? input : `${input}T00:00:00Z`) : input;
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  const targetUtc = Date.UTC(safe.getFullYear(), safe.getMonth(), safe.getDate());
  let diffDays = Math.floor((targetUtc - ANCHOR_AD_UTC) / 86400000);

  let bsYear = ANCHOR_BS_YEAR;
  let bsMonth = 0;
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

  return { year: bsYear, month: bsMonth + 1, day: bsDay };
}

/** Nepal fiscal year runs Shrawan 1 (month 4) through Ashadh end (month 3 next year). */
export function getBsFiscalYear(input: Date | string = new Date()): string {
  const bs = adToBsMonth(input);
  if (bs.month >= 4) {
    const nextShort = String((bs.year + 1) % 100).padStart(2, '0');
    return `${bs.year}/${nextShort}`;
  }
  const prevYear = bs.year - 1;
  const curShort = String(bs.year % 100).padStart(2, '0');
  return `${prevYear}/${curShort}`;
}

export function buildFiscalInvoiceNo(prefix: string, fiscalYear: string, seq: number): string {
  const cleanPrefix = (prefix || 'INV-').trim().toUpperCase();
  const normalizedPrefix = cleanPrefix.endsWith('-') ? cleanPrefix : `${cleanPrefix}-`;
  return `${normalizedPrefix}${fiscalYear}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}
