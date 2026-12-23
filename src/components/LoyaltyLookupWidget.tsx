import { useState } from 'react';
import { Award, Check, Loader2, Search, Sparkles, X } from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import {
  computeEarnedPoints,
  computeRedemptionTiers,
  getLoyaltyTier,
  getNextLoyaltyTier,
  normalizePhoneKey,
} from '../utils/loyalty';
import type { LoyaltyCardPublic } from '../types';

export interface LoyaltySelection {
  card: LoyaltyCardPublic | null;
  redeemPoints: number;
  rewardTierId: string | null;
  discountAmount: number;
}

interface LoyaltyLookupWidgetProps {
  orderAmount: number;
  phoneValue: string;
  onPhoneChange: (phone: string) => void;
  selection: LoyaltySelection;
  onSelectionChange: (next: LoyaltySelection) => void;
  compact?: boolean;
}

export function LoyaltyLookupWidget({
  orderAmount,
  phoneValue,
  onPhoneChange,
  selection,
  onSelectionChange,
  compact = false,
}: LoyaltyLookupWidgetProps) {
  const { settings, formatMoney, lookupLoyaltyCard } = useRestaurant();
  const [searching, setSearching] = useState(false);
  const [notFound, setNotFound] = useState(false);

  if (settings.loyaltyEnabled === false) return null;

  const pointValue = Number(settings.loyaltyPointValue ?? 1);
  const pointsPerUnit = Number(settings.loyaltyPointsPerUnit ?? 0.05);
  const activeCard = selection.card;
  const tier = activeCard ? getLoyaltyTier(activeCard.lifetimePoints) : null;
  const nextTierInfo = activeCard ? getNextLoyaltyTier(activeCard.lifetimePoints) : null;

  const estimatedEarn = computeEarnedPoints({
    netAmount: Math.max(0, orderAmount - selection.discountAmount),
    pointsPerUnit,
    lifetimePoints: activeCard?.lifetimePoints ?? 0,
    enabled: true,
  });

  const rewardOptions = activeCard
    ? computeRedemptionTiers(pointValue, activeCard.points, Math.max(0, orderAmount))
    : [];

  const handleLookup = async () => {
    const key = normalizePhoneKey(phoneValue);
    if (!key) return;
    setSearching(true);
    setNotFound(false);
    try {
      const card = await lookupLoyaltyCard(phoneValue);
      if (!card) {
        setNotFound(true);
        onSelectionChange({ card: null, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
      } else {
        onSelectionChange({ card, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
      }
    } finally {
      setSearching(false);
    }
  };

  const toggleReward = (tierId: string, points: number, discountAmount: number) => {
    if (selection.rewardTierId === tierId) {
      onSelectionChange({ card: activeCard, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
    } else {
      onSelectionChange({ card: activeCard, redeemPoints: points, rewardTierId: tierId, discountAmount });
    }
  };

  const clearCard = () => {
    setNotFound(false);
    onSelectionChange({ card: null, redeemPoints: 0, rewardTierId: null, discountAmount: 0 });
  };

  return (
    <div className="rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] p-2.5 space-y-2 text-xs">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 font-semibold text-[#121A16]">
          <Award className="w-3.5 h-3.5 text-[#047857]" />
          Loyalty Rewards
        </span>
        {estimatedEarn > 0 && (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold text-[#047857]">
            <Sparkles className="w-3 h-3" />
            +{estimatedEarn} pts {tier && tier.earnMultiplier > 1 ? `(${tier.earnMultiplier}×)` : ''}
          </span>
        )}
      </div>

      {!activeCard ? (
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[#6D7D76] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                value={phoneValue}
                onChange={(e) => {
                  onPhoneChange(e.target.value);
                  setNotFound(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleLookup();
                  }
                }}
                placeholder="Member phone (e.g. 9841...)"
                className="w-full h-8 pl-8 pr-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-mono"
              />
            </div>
            <button
              type="button"
              onClick={() => void handleLookup()}
              disabled={searching || !normalizePhoneKey(phoneValue)}
              className="px-2.5 h-8 rounded-lg bg-[#047857] text-white text-[11px] font-semibold hover:bg-[#065F46] disabled:opacity-40 cursor-pointer inline-flex items-center gap-1"
            >
              {searching ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Check'}
            </button>
          </div>
          {notFound && (
            <p className="text-[10px] text-[#6D7D76]">
              No member card found yet — you&apos;ll start earning Bronze points on this order.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 bg-white border border-[#DCE3DF] rounded-lg px-2.5 py-1.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-semibold text-[#121A16] truncate">{activeCard.firstName}</span>
                {tier && (
                  <span className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${tier.badgeBg} ${tier.badgeText} ${tier.badgeBorder}`}>
                    {tier.name} · {tier.earnMultiplier}×
                  </span>
                )}
              </div>
              <p className="text-[10px] font-mono text-[#4B5B54] tabular-nums">
                {activeCard.points} pts available · {activeCard.lifetimePoints} lifetime
              </p>
            </div>
            <button
              type="button"
              onClick={clearCard}
              className="p-1 rounded hover:bg-[#EFF4F1] text-[#6D7D76] cursor-pointer"
              aria-label="Clear loyalty member"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {nextTierInfo && tier && (
            <div className="space-y-0.5">
              <div className="flex justify-between text-[10px] text-[#6D7D76]">
                <span>{nextTierInfo.remainingPts} pts to {nextTierInfo.next.name}</span>
                <span className="font-mono">{nextTierInfo.progressPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#DCE3DF] overflow-hidden">
                <div className={`h-full ${tier.barColor}`} style={{ width: `${nextTierInfo.progressPct}%` }} />
              </div>
            </div>
          )}

          {rewardOptions.some((r) => r.unlocked) ? (
            <div className={`grid ${compact ? 'grid-cols-2' : 'grid-cols-2'} gap-1.5`}>
              {rewardOptions
                .filter((r) => r.unlocked)
                .map((opt) => {
                  const isSelected = selection.rewardTierId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleReward(opt.id, opt.points, opt.discountAmount)}
                      className={`px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#047857] border-[#047857] text-white'
                          : 'bg-white border-[#A7F3D0] text-[#121A16] hover:bg-[#ECFDF5]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] font-semibold">
                        <span className="truncate">{opt.label}</span>
                        {isSelected && <Check className="w-3 h-3 shrink-0" />}
                      </div>
                      <p className={`text-[10px] font-mono tabular-nums ${isSelected ? 'text-[#A7F3D0]' : 'text-[#047857]'}`}>
                        {opt.points} pts &rarr; -{formatMoney(opt.discountAmount)}
                      </p>
                    </button>
                  );
                })}
            </div>
          ) : (
            <p className="text-[10px] text-[#6D7D76]">
              Reach 50 pts to unlock Quick Sip &amp; Café Credit rewards.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
