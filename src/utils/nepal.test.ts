import { describe, expect, it } from 'vitest';
import {
  buildCreditNoteNo,
  buildFiscalInvoiceNo,
  computeNepalTotals,
  isValidPanNumber,
} from './nepal';

describe('computeNepalTotals', () => {
  it('adds VAT on top for exclusive mode', () => {
    const t = computeNepalTotals({ subtotal: 1000, discount: 100, taxRate: 0.13 });
    expect(t.taxableAmount).toBe(900);
    expect(t.vatAmount).toBe(117);
    expect(t.total).toBe(1017);
  });

  it('extracts VAT for inclusive mode', () => {
    const t = computeNepalTotals({ subtotal: 1130, discount: 0, taxRate: 0.13, taxInclusive: true });
    expect(t.taxableAmount).toBe(1000);
    expect(t.vatAmount).toBe(130);
    expect(t.total).toBe(1130);
  });

  it('treats everything as exempt under PAN mode', () => {
    const t = computeNepalTotals({ subtotal: 500, discount: 0, taxRate: 0.13, taxRegMode: 'pan' });
    expect(t.vatAmount).toBe(0);
    expect(t.exemptAmount).toBe(500);
    expect(t.total).toBe(500);
  });

  it('applies service charge before VAT', () => {
    const t = computeNepalTotals({
      subtotal: 1000,
      discount: 0,
      taxRate: 0.13,
      serviceChargeEnabled: true,
      serviceChargeRate: 0.1,
    });
    expect(t.serviceCharge).toBe(100);
    expect(t.vatAmount).toBe(143);
    expect(t.total).toBe(1243);
  });

  it('never goes negative on a discount larger than the subtotal', () => {
    const t = computeNepalTotals({ subtotal: 100, discount: 250, taxRate: 0.13 });
    expect(t.total).toBe(0);
  });
});

describe('fiscal numbering', () => {
  it('formats a padded fiscal invoice number', () => {
    expect(buildFiscalInvoiceNo('inv', '2082/83', 7)).toBe('INV-2082/83-0007');
  });

  it('clamps non-positive sequences to 1', () => {
    expect(buildFiscalInvoiceNo('INV-', '2082/83', 0)).toBe('INV-2082/83-0001');
    expect(buildCreditNoteNo('2082/83', -3)).toBe('CN-2082/83-0001');
  });
});

describe('isValidPanNumber', () => {
  it('accepts exactly 9 digits', () => {
    expect(isValidPanNumber('123456789')).toBe(true);
    expect(isValidPanNumber(' 123456789 ')).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isValidPanNumber('12345678')).toBe(false);
    expect(isValidPanNumber('1234567890')).toBe(false);
    expect(isValidPanNumber('ABCDEFGHI')).toBe(false);
  });
});
