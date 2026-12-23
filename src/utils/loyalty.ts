import type { LoyaltyTierId } from '../types';

export interface LoyaltyMemberTier {
  id: LoyaltyTierId;
  name: string;
  nameNp: string;
  minLifetimePoints: number;
  earnMultiplier: number;
  perk: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  barColor: string;
}

export interface RedemptionTierTemplate {
  id: string;
  points: number;
  bonusMultiplier: number;
  label: string;
  labelNp: string;
}

export interface RedemptionTierOption extends RedemptionTierTemplate {
  discountAmount: number;
  unlocked: boolean;
  eligibleForSubtotal: boolean;
}

export const LOYALTY_MEMBER_TIERS: LoyaltyMemberTier[] = [
  {
    id: 'bronze',
    name: 'Bronze',
    nameNp: 'कांस्य',
    minLifetimePoints: 0,
    earnMultiplier: 1,
    perk: 'Standard 1× point earn rate',
    badgeBg: 'bg-[#F5EFE6]',
    badgeText: 'text-[#8B5A2B]',
    badgeBorder: 'border-[#E0CEB5]',
    barColor: 'bg-[#B07D4B]',
  },
  {
    id: 'silver',
    name: 'Silver',
    nameNp: 'रजत',
    minLifetimePoints: 150,
    earnMultiplier: 1.25,
    perk: '1.25× bonus earn on every order',
    badgeBg: 'bg-[#F1F5F9]',
    badgeText: 'text-[#475569]',
    badgeBorder: 'border-[#CBD5E1]',
    barColor: 'bg-[#64748B]',
  },
  {
    id: 'gold',
    name: 'Gold',
    nameNp: 'स्वर्ण',
    minLifetimePoints: 400,
    earnMultiplier: 1.5,
    perk: '1.5× bonus earn & priority rewards',
    badgeBg: 'bg-[#FFFBEB]',
    badgeText: 'text-[#B45309]',
    badgeBorder: 'border-[#FDE68A]',
    barColor: 'bg-[#D97706]',
  },
  {
    id: 'platinum',
    name: 'Platinum',
    nameNp: 'प्लेटिनम',
    minLifetimePoints: 1000,
    earnMultiplier: 2,
    perk: '2× double points on every visit',
    badgeBg: 'bg-[#ECFDF5]',
    badgeText: 'text-[#047857]',
    badgeBorder: 'border-[#A7F3D0]',
    barColor: 'bg-[#047857]',
  },
];

export const REDEMPTION_TIER_TEMPLATES: RedemptionTierTemplate[] = [
  {
    id: 'tier_50',
    points: 50,
    bonusMultiplier: 1.0,
    label: 'Quick Sip',
    labelNp: 'चिया / कफी छुट',
  },
  {
    id: 'tier_100',
    points: 100,
    bonusMultiplier: 1.1,
    label: 'Café Credit',
    labelNp: 'क्याफे क्रेडिट (+10%)',
  },
  {
    id: 'tier_250',
    points: 250,
    bonusMultiplier: 1.2,
    label: 'Meal Reward',
    labelNp: 'खाना छुट (+20%)',
  },
  {
    id: 'tier_500',
    points: 500,
    bonusMultiplier: 1.3,
    label: 'Feast Credit',
    labelNp: 'भोज क्रेडिट (+30%)',
  },
];

/** Normalizes Nepal/global phone numbers into a stable 7–15 digit lookup key. */
export function normalizePhoneKey(phone: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('977')) {
    return digits.slice(3);
  }
  if (digits.length === 12 && digits.startsWith('977')) {
    return digits.slice(3);
  }
  if (digits.length < 7 || digits.length > 15) return '';
  return digits;
}

/** Extracts only the first word of a customer's name for PII-safe QR lookup cards. */
export function firstNameOnly(fullName: string): string {
  const clean = (fullName || '').trim().split(/\s+/)[0] || 'Guest';
  return clean.slice(0, 32);
}

/** Resolves a customer's loyalty tier from lifetime points (falls back to current points). */
export function getLoyaltyTier(lifetimePoints: number): LoyaltyMemberTier {
  const pts = Math.max(0, Number(lifetimePoints) || 0);
  let active = LOYALTY_MEMBER_TIERS[0];
  for (const tier of LOYALTY_MEMBER_TIERS) {
    if (pts >= tier.minLifetimePoints) active = tier;
  }
  return active;
}

export function getNextLoyaltyTier(
  lifetimePoints: number
): { next: LoyaltyMemberTier; remainingPts: number; progressPct: number } | null {
  const pts = Math.max(0, Number(lifetimePoints) || 0);
  const currentIdx = LOYALTY_MEMBER_TIERS.findIndex((t) => t.id === getLoyaltyTier(pts).id);
  const next = LOYALTY_MEMBER_TIERS[currentIdx + 1];
  if (!next) return null;
  const currentFloor = LOYALTY_MEMBER_TIERS[currentIdx].minLifetimePoints;
  const span = Math.max(1, next.minLifetimePoints - currentFloor);
  const progressPct = Math.max(0, Math.min(100, Math.round(((pts - currentFloor) / span) * 100)));
  return {
    next,
    remainingPts: Math.max(0, next.minLifetimePoints - pts),
    progressPct,
  };
}

/** Builds redeemable reward tiers scaled by the configured point value (NPR per 1 pt). */
export function computeRedemptionTiers(
  pointValue: number,
  availablePoints: number,
  subtotal?: number
): RedemptionTierOption[] {
  const val = Math.max(0, Number(pointValue) || 1);
  const avail = Math.max(0, Math.floor(Number(availablePoints) || 0));
  return REDEMPTION_TIER_TEMPLATES.map((tpl) => {
    const rawDiscount = Number((tpl.points * val * tpl.bonusMultiplier).toFixed(2));
    const discountAmount = subtotal !== undefined ? Math.min(Math.max(0, subtotal), rawDiscount) : rawDiscount;
    return {
      ...tpl,
      discountAmount: Number(discountAmount.toFixed(2)),
      unlocked: avail >= tpl.points,
      eligibleForSubtotal: subtotal === undefined ? true : subtotal > 0,
    };
  });
}

/** Resolves discount amount for either a reward tier ID or custom point redemption. */
export function computeLoyaltyDiscountAmount(params: {
  redeemPoints: number;
  pointValue: number;
  rewardTierId?: string | null;
  maxAmount?: number;
}): number {
  const pts = Math.max(0, Math.round(Number(params.redeemPoints) || 0));
  if (pts <= 0) return 0;
  const val = Math.max(0, Number(params.pointValue) || 1);
  const tpl = params.rewardTierId
    ? REDEMPTION_TIER_TEMPLATES.find((t) => t.id === params.rewardTierId && t.points === pts)
    : undefined;
  const multiplier = tpl ? tpl.bonusMultiplier : 1;
  const discount = Number((pts * val * multiplier).toFixed(2));
  return params.maxAmount !== undefined ? Math.min(Math.max(0, params.maxAmount), discount) : discount;
}

/** Computes points earned on an order, applying the member's tier earn multiplier. */
export function computeEarnedPoints(params: {
  netAmount: number;
  pointsPerUnit: number;
  lifetimePoints: number;
  enabled?: boolean;
}): number {
  if (params.enabled === false) return 0;
  const net = Math.max(0, Number(params.netAmount) || 0);
  const rate = Math.max(0, Number(params.pointsPerUnit) || 0);
  if (net <= 0 || rate <= 0) return 0;
  const tier = getLoyaltyTier(params.lifetimePoints);
  return Math.max(0, Math.round(net * rate * tier.earnMultiplier));
}

export function getTierById(id?: LoyaltyTierId | string): LoyaltyMemberTier {
  return LOYALTY_MEMBER_TIERS.find((t) => t.id === id) || LOYALTY_MEMBER_TIERS[0];
}
