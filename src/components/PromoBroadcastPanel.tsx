import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Megaphone,
  MessageCircle,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useRestaurant } from '../context/RestaurantContext';
import { getLoyaltyTier, LOYALTY_MEMBER_TIERS } from '../utils/loyalty';
import { buildWhatsAppUrl } from '../utils/whatsapp';
import { CUSTOMER_SEGMENTS, type CustomerSegment, type LoyaltyTierId } from '../types';

interface PromoTemplate {
  id: string;
  label: string;
  category: string;
  body: string;
}

const SEASONAL_TEMPLATES: PromoTemplate[] = [
  {
    id: 'dashain',
    label: 'Dashain Blessing & Offer',
    category: 'Festival',
    body: 'नमस्ते {name} ज्यू! शुभ विजया दशमी! Celebrate Dashain at {brand} with promo code {code} for a special festive treat. As our {tier} member ({points} pts), we look forward to welcoming your family!',
  },
  {
    id: 'tihar',
    label: 'Tihar Lights Promo',
    category: 'Festival',
    body: 'नमस्ते {name} ज्यू! तिहारको हार्दिक शुभकामना! Enjoy sparkling dining & stay specials at {brand}. Use code {code} when ordering or booking directly. You currently have {points} loyalty pts!',
  },
  {
    id: 'newyear',
    label: 'Nepali New Year Offer',
    category: 'Festival',
    body: 'नयाँ वर्षको शुभकामना {name} ज्यू! Kick off the New Year at {brand} — mention code {code} for exclusive savings on dine-in, takeaway, and direct room bookings!',
  },
  {
    id: 'weekend_room',
    label: 'Weekend Stay & Dinner',
    category: 'Hotel',
    body: 'Hi {name}! Escape for a relaxing weekend at {brand}. Book directly (zero OTA commission) and enjoy complimentary welcome tea + dinner discount using code {code}. Reply to reserve!',
  },
  {
    id: 'monsoon_momo',
    label: 'Monsoon Momo & Tea',
    category: 'Restaurant',
    body: 'Hi {name}! Rainy day craving? Drop by {brand} or order direct for hot momo, thukpa & masala chiya. Use code {code} today and earn bonus {tier} loyalty points!',
  },
  {
    id: 'winback',
    label: 'We Miss You (Win-Back)',
    category: 'Retention',
    body: 'नमस्ते {name} ज्यू! It has been a while since your last visit to {brand}. Your {points} loyalty points ({tier} tier) are waiting! Show code {code} on your next visit.',
  },
];

function isUnicodeText(s: string): boolean {
  return /[^\x00-\x7F]/.test(s);
}

export function PromoBroadcastPanel() {
  const { customers, coupons, settings, formatMoney, notify } = useRestaurant();

  const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegment>('all');
  const [tierFilter, setTierFilter] = useState<'all' | LoyaltyTierId>('all');
  const [khataFilter, setKhataFilter] = useState<'all' | 'due' | 'clear'>('all');
  const [minSpend, setMinSpend] = useState('0');
  const [onlyWithPhone, setOnlyWithPhone] = useState(true);

  const [selectedTemplateId, setSelectedTemplateId] = useState(SEASONAL_TEMPLATES[0].id);
  const [promoCode, setPromoCode] = useState(coupons.find((c) => c.active)?.code || 'FESTIVE10');
  const [message, setMessage] = useState(SEASONAL_TEMPLATES[0].body);
  const [sentIds, setSentIds] = useState<string[]>([]);

  const audience = useMemo(() => {
    const minVal = Math.max(0, Number(minSpend) || 0);
    return customers.filter((c) => {
      if (onlyWithPhone && !(c.phone || '').replace(/\D/g, '').length) return false;
      if (segmentFilter !== 'all' && c.segment !== segmentFilter) return false;
      const lifetime = c.lifetimeLoyaltyPoints ?? c.loyaltyPoints ?? 0;
      const tier = getLoyaltyTier(lifetime);
      if (tierFilter !== 'all' && tier.id !== tierFilter) return false;
      const due = c.khataBalance ?? 0;
      if (khataFilter === 'due' && due <= 0) return false;
      if (khataFilter === 'clear' && due > 0) return false;
      if (c.totalSpent < minVal) return false;
      return true;
    });
  }, [customers, segmentFilter, tierFilter, khataFilter, minSpend, onlyWithPhone]);

  const unicode = isUnicodeText(message);
  const maxSingleSeg = unicode ? 70 : 160;
  const segCount = Math.max(1, Math.ceil(message.length / (unicode ? 67 : 153)));

  const renderForCustomer = (c: (typeof customers)[number]) => {
    const lifetime = c.lifetimeLoyaltyPoints ?? c.loyaltyPoints ?? 0;
    const tier = getLoyaltyTier(lifetime);
    return message
      .replaceAll('{name}', c.name.split(' ')[0] || c.name)
      .replaceAll('{tier}', tier.name)
      .replaceAll('{points}', String(c.loyaltyPoints ?? 0))
      .replaceAll('{code}', promoCode.trim() || 'WELCOME')
      .replaceAll('{brand}', settings.restaurantName);
  };

  const sentCount = audience.filter((c) => sentIds.includes(c.id)).length;
  const sentPct = audience.length > 0 ? Math.round((sentCount / audience.length) * 100) : 0;

  const markSent = (id: string) => {
    setSentIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
  };

  const handleCopyPhones = async () => {
    const phones = audience.map((c) => (c.phone || '').trim()).filter(Boolean);
    if (phones.length === 0) {
      notify('No phone numbers in selected audience.', 'amber');
      return;
    }
    try {
      await navigator.clipboard.writeText(phones.join(', '));
      notify(`Copied ${phones.length} phone numbers for SMS gateway.`);
    } catch {
      notify('Could not copy automatically — export CSV instead.', 'amber');
    }
  };

  const handleExportCsv = () => {
    const rows = [
      ['Name', 'Phone', 'Segment', 'Loyalty Tier', 'Points', 'Total Spent', 'Personalized Message'],
      ...audience.map((c) => {
        const tier = getLoyaltyTier(c.lifetimeLoyaltyPoints ?? c.loyaltyPoints ?? 0);
        return [
          c.name,
          c.phone,
          c.segment,
          tier.name,
          String(c.loyaltyPoints ?? 0),
          String(c.totalSpent ?? 0),
          renderForCustomer(c),
        ];
      }),
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v ?? '').replaceAll('"', '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `promo_broadcast_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`Exported ${audience.length} recipients to CSV.`);
  };

  return (
    <div className="space-y-5">
      <div className="grid lg:grid-cols-12 gap-5">
        {/* Composer */}
        <div className="lg:col-span-5 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm text-[#121A16] flex items-center gap-1.5">
              <Megaphone className="w-4 h-4 text-[#047857]" />
              Seasonal Campaign Composer
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]">
              {audience.length} targeted
            </span>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-[#4B5B54]">Quick Nepal Templates</p>
            <div className="flex flex-wrap gap-1.5">
              {SEASONAL_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  onClick={() => {
                    setSelectedTemplateId(tpl.id);
                    setMessage(tpl.body);
                  }}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border cursor-pointer ${
                    selectedTemplateId === tpl.id
                      ? 'bg-[#047857] text-white border-[#047857]'
                      : 'bg-[#F6F8F7] border-[#DCE3DF] text-[#4B5B54] hover:border-[#047857]'
                  }`}
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Promo Code ({`{code}`})</label>
              <input
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                list="active-promo-codes"
                placeholder="DASHAIN15"
                className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono uppercase"
              />
              <datalist id="active-promo-codes">
                {coupons.filter((c) => c.active).map((c) => (
                  <option key={c.id} value={c.code} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block font-medium text-[#4B5B54] mb-1">Min Spend (NPR)</label>
              <input
                type="number"
                min={0}
                value={minSpend}
                onChange={(e) => setMinSpend(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[#4B5B54]">Message Body</span>
              <span className="font-mono text-[#6D7D76]">
                {message.length}/{maxSingleSeg} ({segCount} SMS{unicode ? ' · Unicode' : ''})
              </span>
            </div>
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7] text-xs leading-relaxed focus:outline-none focus:border-[#047857]"
            />
            <p className="text-[10px] text-[#6D7D76]">
              Tokens: <span className="font-mono">{'{name}'}</span>, <span className="font-mono">{'{tier}'}</span>,{' '}
              <span className="font-mono">{'{points}'}</span>, <span className="font-mono">{'{code}'}</span>,{' '}
              <span className="font-mono">{'{brand}'}</span>
            </p>
          </div>

          {/* Audience Filters */}
          <div className="pt-3 border-t border-[#DCE3DF] space-y-2.5 text-xs">
            <p className="font-semibold text-[#121A16] flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#047857]" />
              Target Audience
            </p>
            <div className="grid grid-cols-3 gap-2">
              <select
                value={segmentFilter}
                onChange={(e) => setSegmentFilter(e.target.value as 'all' | CustomerSegment)}
                className="h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white"
              >
                <option value="all">All Segments</option>
                {CUSTOMER_SEGMENTS.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as 'all' | LoyaltyTierId)}
                className="h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white"
              >
                <option value="all">All Tiers</option>
                {LOYALTY_MEMBER_TIERS.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <select
                value={khataFilter}
                onChange={(e) => setKhataFilter(e.target.value as 'all' | 'due' | 'clear')}
                className="h-9 px-2 rounded-lg border border-[#DCE3DF] bg-white"
              >
                <option value="all">Any Khata</option>
                <option value="due">Khata Due &gt; 0</option>
                <option value="clear">No Due</option>
              </select>
            </div>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-[#4B5B54] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyWithPhone}
                onChange={(e) => setOnlyWithPhone(e.target.checked)}
              />
              Only include customers with a phone number
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => void handleCopyPhones()}
              className="h-9 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[#047857] hover:text-[#047857] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Copy SMS List
            </button>
            <button
              onClick={handleExportCsv}
              className="h-9 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:border-[#047857] hover:text-[#047857] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Sequential 1-Click WhatsApp Queue */}
        <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-[#DCE3DF] bg-[#F6F8F7] space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-sm text-[#121A16]">
                  1-Click WhatsApp Broadcast Queue ({sentCount}/{audience.length})
                </h3>
                <p className="text-[11px] text-[#6D7D76]">
                  Personalized per recipient using their name, loyalty tier, and points.
                </p>
              </div>
              {sentIds.length > 0 && (
                <button
                  onClick={() => setSentIds([])}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#DCE3DF] bg-white text-[11px] text-[#4B5B54] hover:text-[#121A16] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset Progress
                </button>
              )}
            </div>
            <div className="w-full h-2 rounded-full bg-[#DCE3DF] overflow-hidden">
              <div
                className="h-full bg-[#047857] transition-all duration-300"
                style={{ width: `${sentPct}%` }}
              />
            </div>
          </div>

          <div className="divide-y divide-[#DCE3DF] max-h-[540px] overflow-y-auto">
            {audience.length === 0 ? (
              <p className="p-10 text-center text-xs text-[#6D7D76]">
                No customers match these campaign filters.
              </p>
            ) : (
              audience.map((c) => {
                const lifetime = c.lifetimeLoyaltyPoints ?? c.loyaltyPoints ?? 0;
                const tier = getLoyaltyTier(lifetime);
                const isSent = sentIds.includes(c.id);
                const url = buildWhatsAppUrl(c.phone, renderForCustomer(c));
                return (
                  <div
                    key={c.id}
                    className={`px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs ${
                      isSent ? 'bg-[#ECFDF5]/50' : 'hover:bg-[#F6F8F7]'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#121A16]">{c.name}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold ${tier.badgeBg} ${tier.badgeText} ${tier.badgeBorder}`}
                        >
                          {tier.name}
                        </span>
                        <span className="text-[10px] text-[#6D7D76]">{c.segment}</span>
                      </div>
                      <p className="font-mono text-[11px] text-[#4B5B54]">
                        {c.phone || 'No phone'} · {c.loyaltyPoints} pts · {formatMoney(c.totalSpent)} spent
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          setSentIds((prev) =>
                            prev.includes(c.id) ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )
                        }
                        className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                          isSent
                            ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                            : 'bg-white border-[#DCE3DF] text-[#6D7D76]'
                        }`}
                      >
                        {isSent ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                        {isSent ? 'Sent' : 'Mark'}
                      </button>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => markSent(c.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-[11px] font-semibold hover:bg-[#065F46]"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Send WhatsApp
                      </a>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
