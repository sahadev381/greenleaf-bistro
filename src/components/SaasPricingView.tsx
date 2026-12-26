import { useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Lock,
  MessageCircle,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useSaas } from '../context/SaasContext';
import { useRestaurant } from '../context/RestaurantContext';
import {
  SAAS_PLANS,
  type AppView,
  type SaasBillingCycle,
  type SaasFeatureFlags,
  type SaasPlanId,
} from '../types';
import { formatNepaliNumber } from '../utils/nepal';

interface SaasPricingViewProps {
  onNavigate: (view: AppView) => void;
}

const FEATURE_LABELS: Array<{ key: keyof SaasFeatureFlags; label: string; labelNp: string }> = [
  { key: 'onlineStorefront', label: 'Online Storefront & Ordering', labelNp: 'अनलाइन मेनु र अर्डर' },
  { key: 'qrOrdering', label: 'Table & Room QR Ordering', labelNp: 'टेबल र कोठा क्यूआर अर्डर' },
  { key: 'accountingIrd', label: 'Accounting & IRD VAT Reports', labelNp: 'लेखा र आन्तरिक राजस्व' },
  { key: 'whatsappPromo', label: 'WhatsApp CRM & Promo Hub', labelNp: 'ह्वाट्सएप अफर र CRM' },
  { key: 'hotelPms', label: 'Hotel PMS, Rack & KYC', labelNp: 'होटल PMS र KYC' },
  { key: 'banquetEvents', label: 'Banquet BEO & Weddings', labelNp: 'ब्याङ्क्वेट र विवाह कोटेशन' },
];

export function SaasPricingView({ onNavigate }: SaasPricingViewProps) {
  const { submitTrialRequest } = useSaas();
  const { settings } = useRestaurant();

  const [cycle, setCycle] = useState<SaasBillingCycle>('monthly');
  const [selectedPlan, setSelectedPlan] = useState<SaasPlanId>('pro_restaurant');
  const [businessName, setBusinessName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [city, setCity] = useState('Kathmandu');
  const [propertyType, setPropertyType] = useState<'restaurant' | 'hotel' | 'both'>('both');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const paidPlans = SAAS_PLANS.filter((p) => p.id !== 'trial');

  const handleChoosePlan = (planId: SaasPlanId) => {
    setSelectedPlan(planId);
    const el = document.getElementById('trial-request-form');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await submitTrialRequest({
        businessName,
        ownerName,
        phone,
        email,
        city,
        propertyType,
        planId: selectedPlan,
        billingCycle: cycle,
        notes,
      });
      if (res.ok) {
        setSubmittedId(res.id || 'SUBMITTED');
      } else {
        setErrorMsg(res.error || 'Please check your details and try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const waSalesUrl = (() => {
    const cleanPhone = (settings.phone || '9800000000').replace(/\D/g, '');
    const npPhone = cleanPhone.startsWith('977') ? cleanPhone : `977${cleanPhone}`;
    const msg = `Namaste! I want to activate a 14-day free trial for ${businessName || 'my restaurant/hotel'} (${selectedPlan} - ${cycle}).`;
    return `https://wa.me/${npPhone}?text=${encodeURIComponent(msg)}`;
  })();

  return (
    <div className="min-h-screen bg-[#F6F8F7] text-[#121A16]">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white border-b border-[#DCE3DF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate('storefront')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCE3DF] text-xs font-medium text-[#4B5B54] hover:bg-[#EFF4F1] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Storefront
            </button>
            <div className="hidden sm:flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#047857]" />
              <span className="font-display text-sm font-bold">{settings.restaurantName} Cloud</span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onNavigate('saas_admin')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#047857] hover:text-white cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              SaaS Owner Login
            </button>
            <button
              onClick={() => onNavigate('dashboard')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Operations Login
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-12 space-y-14">
        {/* Hero */}
        <section className="text-center max-w-3xl mx-auto space-y-4">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#047857]">
            <Sparkles className="w-3.5 h-3.5" />
            Built for Nepal Hospitality · नेपालका रेस्टुरेन्ट र होटलका लागि
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-[#121A16]">
            Simple NPR Pricing. Every Module Ready on Day One.
          </h1>
          <p className="text-sm sm:text-base text-[#4B5B54] leading-relaxed">
            Run POS billing, QR ordering, IRD-style 13% VAT &amp; BS reports, Hotel PMS, Banquet BEO quotes,
            and WhatsApp promos in one cloud workspace. Start with a free 14-day trial — pay later via Fonepay, eSewa, Khalti, or Bank.
          </p>

          {/* Billing cycle toggle */}
          <div className="pt-3 inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#DCE3DF]">
            <button
              onClick={() => setCycle('monthly')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                cycle === 'monthly' ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:text-[#121A16]'
              }`}
            >
              Monthly Billing
            </button>
            <button
              onClick={() => setCycle('annual')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                cycle === 'annual' ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:text-[#121A16]'
              }`}
            >
              Annual (2 Months Free)
            </button>
          </div>
        </section>

        {/* Pricing Cards */}
        <section className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
          {paidPlans.map((plan) => {
            const isPopular = plan.id === 'hotel_suite';
            const price = cycle === 'annual' ? plan.annualPriceNpr : plan.monthlyPriceNpr;
            const perMonthEq = cycle === 'annual' ? Math.round(plan.annualPriceNpr / 12) : plan.monthlyPriceNpr;
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-2xl p-6 flex flex-col border ${
                  isPopular ? 'border-[#047857] ring-1 ring-[#047857]' : 'border-[#DCE3DF]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-2">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#121A16]">{plan.name}</h2>
                    <p className="text-[11px] text-[#6D7D76]">{plan.nameNp}</p>
                  </div>
                  {isPopular && (
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#047857] bg-[#ECFDF5] border border-[#A7F3D0] px-2 py-0.5 rounded">
                      Popular
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#4B5B54] min-h-[34px] mb-4">{plan.tagline}</p>

                <div className="mb-5 pb-5 border-b border-[#DCE3DF]">
                  <div className="flex items-baseline gap-1">
                    <span className="font-mono text-3xl font-bold text-[#121A16] tabular-nums">
                      रू {formatNepaliNumber(price)}
                    </span>
                    <span className="text-xs text-[#6D7D76]">/{cycle === 'annual' ? 'yr' : 'mo'}</span>
                  </div>
                  {cycle === 'annual' && (
                    <p className="text-[11px] text-[#047857] font-mono mt-1">
                      ≈ रू {formatNepaliNumber(perMonthEq)}/month (Save 2 months)
                    </p>
                  )}
                </div>

                <div className="space-y-2 text-xs text-[#4B5B54] mb-6 flex-1">
                  <p className="font-mono text-[11px] text-[#121A16] font-semibold pb-1">
                    Up to {plan.maxBranches} branch · {plan.maxStaff} staff
                    {plan.maxRooms > 0 ? ` · ${plan.maxRooms} rooms` : ''}
                  </p>
                  {FEATURE_LABELS.map((f) => {
                    const has = plan.features[f.key];
                    return (
                      <div key={f.key} className={`flex items-center gap-2 ${has ? 'text-[#121A16]' : 'text-[#9CA3AF]'}`}>
                        {has ? (
                          <Check className="w-3.5 h-3.5 text-[#047857] shrink-0" />
                        ) : (
                          <X className="w-3.5 h-3.5 text-[#D1D5DB] shrink-0" />
                        )}
                        <span>{f.label}</span>
                      </div>
                    );
                  })}
                </div>

                <button
                  onClick={() => handleChoosePlan(plan.id)}
                  className={`w-full py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    isPopular || selectedPlan === plan.id
                      ? 'bg-[#047857] text-white hover:bg-[#065F46]'
                      : 'bg-[#EFF4F1] text-[#065F46] hover:bg-[#047857] hover:text-white'
                  }`}
                >
                  Start 14-Day Free Trial
                </button>
              </div>
            );
          })}
        </section>

        {/* Feature Comparison Matrix */}
        <section className="bg-white border border-[#DCE3DF] rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#DCE3DF] bg-[#EFF4F1]">
            <h2 className="font-display text-base font-bold text-[#121A16]">
              Compare Modules Across Plans · मोड्युल तुलना
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F6F8F7] text-[#4B5B54]">
                <tr>
                  <th className="px-5 py-3 text-left border-b border-r border-[#DCE3DF]">Module / Feature</th>
                  {paidPlans.map((p) => (
                    <th key={p.id} className="px-4 py-3 text-center border-b border-r last:border-r-0 border-[#DCE3DF] font-semibold text-[#121A16]">
                      {p.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURE_LABELS.map((f) => (
                  <tr key={f.key} className="border-b last:border-b-0 border-[#DCE3DF]">
                    <td className="px-5 py-3 border-r border-[#DCE3DF]">
                      <span className="font-medium text-[#121A16]">{f.label}</span>
                      <span className="block text-[11px] text-[#6D7D76]">{f.labelNp}</span>
                    </td>
                    {paidPlans.map((p) => (
                      <td key={p.id} className="px-4 py-3 text-center border-r last:border-r-0 border-[#DCE3DF]">
                        {p.features[f.key] ? (
                          <Check className="w-4 h-4 text-[#047857] mx-auto" />
                        ) : (
                          <span className="text-[#9CA3AF]">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr className="border-t border-[#DCE3DF] bg-[#F6F8F7]">
                  <td className="px-5 py-3 font-medium text-[#121A16] border-r border-[#DCE3DF]">Max Branches / Staff / Rooms</td>
                  {paidPlans.map((p) => (
                    <td key={p.id} className="px-4 py-3 text-center font-mono text-[11px] text-[#4B5B54] border-r last:border-r-0 border-[#DCE3DF]">
                      {p.maxBranches} / {p.maxStaff} / {p.maxRooms || '—'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Trial Request Form */}
        <section id="trial-request-form" className="grid lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857] uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              No Card Required · कार्ड आवश्यक छैन
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#121A16]">
              Request Your 14-Day Free Trial
            </h2>
            <p className="text-sm text-[#4B5B54] leading-relaxed">
              Submit your restaurant or hotel details and our onboarding team will configure your Nepal NPR menu,
              VAT/PAN invoice format, QR tables, and staff accounts.
            </p>
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-4 space-y-2 text-xs text-[#4B5B54]">
              <p className="font-semibold text-[#121A16]">Accepted Nepal Renewal Channels</p>
              <p>Fonepay QR · eSewa · Khalti · ConnectIPS / Bank Transfer · Cash Collection</p>
            </div>
            <a
              href={waSalesUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] text-xs font-semibold hover:bg-[#047857] hover:text-white transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Chat on WhatsApp Instead
            </a>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-2xl p-6 sm:p-8">
            {submittedId ? (
              <div className="py-8 text-center space-y-3">
                <CheckCircle2 className="w-12 h-12 text-[#047857] mx-auto" />
                <h3 className="font-display text-2xl font-bold text-[#121A16]">Trial Request Received!</h3>
                <p className="text-sm text-[#4B5B54] max-w-md mx-auto">
                  Thank you, <strong>{ownerName}</strong>. Your request for <strong>{businessName}</strong> has been logged
                  (Ref: <span className="font-mono text-[#047857]">{submittedId}</span>). Our team will call or WhatsApp{' '}
                  <strong>{phone}</strong> shortly.
                </p>
                <div className="pt-4 flex flex-wrap justify-center gap-3">
                  <button
                    onClick={() => onNavigate('storefront')}
                    className="px-5 py-2.5 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
                  >
                    Back to Storefront
                  </button>
                  <button
                    onClick={() => {
                      setSubmittedId(null);
                      setBusinessName('');
                      setNotes('');
                    }}
                    className="px-5 py-2.5 rounded-lg border border-[#DCE3DF] text-xs font-semibold text-[#4B5B54] cursor-pointer"
                  >
                    Submit Another Request
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
                <h3 className="font-display text-lg font-bold text-[#121A16]">Business &amp; Contact Details</h3>
                {errorMsg && (
                  <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                    {errorMsg}
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">Business Name *</span>
                    <input
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="e.g., Himalayan Roast Cafe"
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">Owner / Manager Name *</span>
                    <input
                      required
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                      placeholder="Full name"
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">Phone / WhatsApp *</span>
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="98XXXXXXXX"
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] font-mono text-sm"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">Email *</span>
                    <input
                      required
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="owner@business.com"
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">City *</span>
                    <input
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Kathmandu, Pokhara, Chitwan..."
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] text-sm"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">Property Type</span>
                    <select
                      value={propertyType}
                      onChange={(e) => setPropertyType(e.target.value as 'restaurant' | 'hotel' | 'both')}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white text-sm"
                    >
                      <option value="restaurant">Restaurant / Cafe / Bakery</option>
                      <option value="hotel">Hotel / Lodge / Resort</option>
                      <option value="both">Hotel + Restaurant (Both)</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">Selected Plan</span>
                    <select
                      value={selectedPlan}
                      onChange={(e) => setSelectedPlan(e.target.value as SaasPlanId)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white text-sm"
                    >
                      {paidPlans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} — रू {formatNepaliNumber(cycle === 'annual' ? p.annualPriceNpr : p.monthlyPriceNpr)}/{cycle === 'annual' ? 'yr' : 'mo'}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="font-medium text-[#4B5B54]">Billing Cycle</span>
                    <select
                      value={cycle}
                      onChange={(e) => setCycle(e.target.value as SaasBillingCycle)}
                      className="w-full h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white text-sm"
                    >
                      <option value="monthly">Monthly</option>
                      <option value="annual">Annual (2 Months Free)</option>
                    </select>
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="font-medium text-[#4B5B54]">Notes / Requirements (optional)</span>
                  <textarea
                    rows={3}
                    maxLength={400}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Number of tables, rooms, branches, or migration needs..."
                    className="w-full p-3 rounded-lg border border-[#DCE3DF] text-sm"
                  />
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-lg bg-[#047857] text-white text-sm font-semibold hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? 'Submitting Request...' : 'Request 14-Day Free Trial'}
                </button>
              </form>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
