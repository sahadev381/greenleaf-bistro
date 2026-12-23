import { describe, expect, it } from 'vitest';
import {
  computeEarnedPoints,
  computeLoyaltyDiscountAmount,
  getLoyaltyTier,
  getNextLoyaltyTier,
  LOYALTY_MEMBER_TIERS,
  normalizePhoneKey,
} from './loyalty';

describe('getLoyaltyTier', () => {
  it('clamps negative points to the entry tier', () => {
    expect(getLoyaltyTier(-50).id).toBe(LOYALTY_MEMBER_TIERS[0].id);
  });

  it('returns the highest tier whose threshold is met', () => {
    const top = LOYALTY_MEMBER_TIERS[LOYALTY_MEMBER_TIERS.length - 1];
    expect(getLoyaltyTier(top.minLifetimePoints).id).toBe(top.id);
    expect(getLoyaltyTier(top.minLifetimePoints + 9999).id).toBe(top.id);
  });

  it('returns null next tier for the top tier', () => {
    const top = LOYALTY_MEMBER_TIERS[LOYALTY_MEMBER_TIERS.length - 1];
    expect(getNextLoyaltyTier(top.minLifetimePoints)).toBeNull();
  });

  it('reports remaining points progress', () => {
    const next = getNextLoyaltyTier(0);
    expect(next).not.toBeNull();
    expect(next!.remainingPts).toBe(next!.next.minLifetimePoints);
    expect(next!.progressPct).toBe(0);
  });
});

describe('computeLoyaltyDiscountAmount', () => {
  it('returns 0 when no points are redeemed', () => {
    expect(computeLoyaltyDiscountAmount({ redeemPoints: 0, pointValue: 1 })).toBe(0);
  });

  it('caps the discount at maxAmount', () => {
    expect(
      computeLoyaltyDiscountAmount({ redeemPoints: 100, pointValue: 2, maxAmount: 50 })
    ).toBe(50);
  });

  it('converts points at the configured value', () => {
    expect(computeLoyaltyDiscountAmount({ redeemPoints: 10, pointValue: 1.5 })).toBe(15);
  });
});

describe('computeEarnedPoints', () => {
  it('returns 0 when disabled or rate is 0', () => {
    expect(computeEarnedPoints({ netAmount: 100, pointsPerUnit: 1, enabled: false, lifetimePoints: 0 })).toBe(0);
    expect(computeEarnedPoints({ netAmount: 100, pointsPerUnit: 0, lifetimePoints: 0 })).toBe(0);
  });

  it('earns at least the base rate for a positive order', () => {
    expect(computeEarnedPoints({ netAmount: 100, pointsPerUnit: 1, lifetimePoints: 0 })).toBeGreaterThanOrEqual(100);
  });
});

describe('normalizePhoneKey', () => {
  it('normalizes Nepal numbers to a stable key', () => {
    expect(normalizePhoneKey('980-100-0001')).toBe(normalizePhoneKey('9801000001'));
  });
});
