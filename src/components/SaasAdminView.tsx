import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  CheckCircle2,
  CloudUpload,
  CreditCard,
  Download,
  Edit3,
  Layers,
  LayoutDashboard,
  MessageCircle,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  Receipt,
  Search,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useSaas, type SaveInvoiceInput, type SaveTenantInput } from '../context/SaasContext';
import { useRestaurant } from '../context/RestaurantContext';
import {
  SAAS_PLANS,
  type PropertyMode,
  type SaasBillingCycle,
  type SaasFeatureFlags,
  type SaasInvoice,
  type SaasPaymentMethod,
  type SaasPlanId,
  type SaasTenant,
  type SaasTenantStatus,
} from '../types';
import { addDaysIso, todayIsoAd } from '../utils/hotel';
import { adToBs, formatNepaliNumber } from '../utils/nepal';

type SaasTab = 'overview' | 'tenants' | 'trials' | 'features' | 'billing' | 'plans';

const STATUS_STYLE: Record<SaasTenantStatus, string> = {
  active: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]',
  trial: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]',
  past_due: 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]',
  suspended: 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]',
  churned: 'bg-[#F3F4F6] border-[#D1D5DB] text-[#4B5563]',
};

const INVOICE_STYLE: Record<SaasInvoice['status'], string> = {
  paid: 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]',
  pending: 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]',
  overdue: 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]',
  void: 'bg-[#F3F4F6] border-[#D1D5DB] text-[#4B5563]',
};

const FEATURE_META: Array<{ key: keyof SaasFeatureFlags; label: string; short: string }> = [
  { key: 'hotelPms', label: 'Hotel PMS & KYC', short: 'Hotel PMS' },
  { key: 'qrOrdering', label: 'Table & Room QR', short: 'QR Orders' },
  { key: 'accountingIrd', label: 'Accounting & IRD', short: 'IRD / Acct' },
  { key: 'whatsappPromo', label: 'WhatsApp Promo Hub', short: 'WhatsApp' },
  { key: 'banquetEvents', label: 'Banquet & BEO', short: 'Banquet' },
  { key: 'onlineStorefront', label: 'Online Storefront', short: 'Storefront' },
];

const npr = (v: number) => `रू ${formatNepaliNumber(Math.round(v), true)}`;

function buildWaLink(phone: string, text: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const normalized = digits.length === 10 && digits.startsWith('9') ? `977${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

function daysUntil(dateIso: string): number {
  const target = new Date(`${dateIso}T00:00:00Z`).getTime();
  const today = new Date(`${todayIsoAd()}T00:00:00Z`).getTime();
  return Math.round((target - today) / 86_400_000);
}

const emptyTenantForm = (): SaveTenantInput => {
  const starterPlan = SAAS_PLANS.find((p) => p.id === 'pro_restaurant') || SAAS_PLANS[0];
  return {
    businessName: '',
    businessNameNp: '',
    ownerName: '',
    ownerEmail: '',
    phone: '',
    city: 'Kathmandu',
    panVatNo: '',
    propertyType: 'both',
    planId: starterPlan.id,
    billingCycle: 'monthly',
    monthlyPriceNpr: starterPlan.monthlyPriceNpr,
    status: 'trial',
    trialEndsAt: addDaysIso(todayIsoAd(), 14),
    renewalDate: addDaysIso(todayIsoAd(), 14),
    maxBranches: starterPlan.maxBranches,
    maxStaff: starterPlan.maxStaff,
    maxRooms: starterPlan.maxRooms,
    features: { ...starterPlan.features },
    notes: '',
  };
};

export function SaasAdminView() {
  const { settings, notify } = useRestaurant();
  const {
    tenants,
    invoices,
    trialRequests,
    usingStarterSaas,
    activeTenantId,
    activeTenant,
    switchTenant,
    saveTenant,
    toggleTenantStatus,
    toggleTenantFeature,
    deleteTenant,
    saveInvoice,
    markInvoicePaid,
    deleteInvoice,
    approveTrialRequest,
    dismissTrialRequest,
    seedStarterSaasData,
  } = useSaas();
  const pendingTrialCount = trialRequests.filter((r) => r.status === 'pending').length;

  const [tab, setTab] = useState<SaasTab>('overview');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | SaasTenantStatus>('all');
  const [planFilter, setPlanFilter] = useState<'all' | SaasPlanId>('all');
  const [invStatusFilter, setInvStatusFilter] = useState<'all' | SaasInvoice['status']>('all');

  // Modals
  const [tenantModalOpen, setTenantModalOpen] = useState(false);
  const [tenantDraft, setTenantDraft] = useState<SaveTenantInput>(() => emptyTenantForm());
  const [invModalOpen, setInvModalOpen] = useState(false);
  const [invDraft, setInvDraft] = useState<SaveInvoiceInput | null>(null);
  const [verifyInv, setVerifyInv] = useState<SaasInvoice | null>(null);
  const [verifyMethod, setVerifyMethod] = useState<SaasPaymentMethod>('fonepay');
  const [verifyRef, setVerifyRef] = useState('');
  const [verifyNote, setVerifyNote] = useState('');
  const [printInv, setPrintInv] = useState<SaasInvoice | null>(null);
  const [saving, setSaving] = useState(false);

  // Analytics
  const analytics = useMemo(() => {
    const active = tenants.filter((t) => t.status === 'active');
    const trial = tenants.filter((t) => t.status === 'trial');
    const pastDue = tenants.filter((t) => t.status === 'past_due');
    const suspended = tenants.filter((t) => t.status === 'suspended');
    const churned = tenants.filter((t) => t.status === 'churned');

    const mrr = active.reduce((s, t) => s + Number(t.monthlyPriceNpr || 0), 0);
    const atRiskMrr = pastDue.reduce((s, t) => s + Number(t.monthlyPriceNpr || 0), 0);
    const arr = mrr * 12;
    const paidTotal = invoices
      .filter((i) => i.status === 'paid')
      .reduce((s, i) => s + Number(i.amountNpr || 0), 0);
    const pendingTotal = invoices
      .filter((i) => i.status === 'pending' || i.status === 'overdue')
      .reduce((s, i) => s + Number(i.amountNpr || 0), 0);
    const churnRate =
      tenants.length > 0 ? Math.round((churned.length / tenants.length) * 1000) / 10 : 0;

    const expiringSoon = tenants
      .filter((t) => t.status !== 'churned' && daysUntil(t.renewalDate) <= 14)
      .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));

    const byPlan = SAAS_PLANS.map((plan) => {
      const list = tenants.filter((t) => t.planId === plan.id);
      const rev = list
        .filter((t) => t.status === 'active')
        .reduce((s, t) => s + Number(t.monthlyPriceNpr || 0), 0);
      return { plan, count: list.length, rev };
    });

    const byCityMap = new Map<string, number>();
    for (const t of tenants) {
      byCityMap.set(t.city || 'Other', (byCityMap.get(t.city || 'Other') || 0) + 1);
    }
    const byCity = Array.from(byCityMap.entries()).sort((a, b) => b[1] - a[1]);

    return {
      total: tenants.length,
      activeCount: active.length,
      trialCount: trial.length,
      pastDueCount: pastDue.length,
      suspendedCount: suspended.length,
      churnedCount: churned.length,
      mrr,
      atRiskMrr,
      arr,
      paidTotal,
      pendingTotal,
      churnRate,
      expiringSoon,
      byPlan,
      byCity,
    };
  }, [tenants, invoices]);

  const filteredTenants = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (planFilter !== 'all' && t.planId !== planFilter) return false;
      if (!q) return true;
      return (
        t.businessName.toLowerCase().includes(q) ||
        (t.businessNameNp || '').toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q) ||
        t.ownerEmail.toLowerCase().includes(q) ||
        t.city.toLowerCase().includes(q) ||
        t.phone.includes(q)
      );
    });
  }, [tenants, search, statusFilter, planFilter]);

  const filteredInvoices = useMemo(
    () => invoices.filter((i) => invStatusFilter === 'all' || i.status === invStatusFilter),
    [invoices, invStatusFilter]
  );

  const openNewTenant = () => {
    setTenantDraft(emptyTenantForm());
    setTenantModalOpen(true);
  };

  const openEditTenant = (t: SaasTenant) => {
    setTenantDraft({
      id: t.id,
      businessName: t.businessName,
      businessNameNp: t.businessNameNp || '',
      ownerName: t.ownerName,
      ownerEmail: t.ownerEmail,
      phone: t.phone,
      city: t.city,
      panVatNo: t.panVatNo || '',
      propertyType: t.propertyType,
      planId: t.planId,
      billingCycle: t.billingCycle,
      monthlyPriceNpr: t.monthlyPriceNpr,
      status: t.status,
      trialEndsAt: t.trialEndsAt || '',
      renewalDate: t.renewalDate,
      maxBranches: t.maxBranches,
      maxStaff: t.maxStaff,
      maxRooms: t.maxRooms,
      features: { ...t.features },
      notes: t.notes || '',
    });
    setTenantModalOpen(true);
  };

  const applyPlanToDraft = (planId: SaasPlanId) => {
    const plan = SAAS_PLANS.find((p) => p.id === planId);
    if (!plan) return;
    setTenantDraft((prev) => ({
      ...prev,
      planId,
      monthlyPriceNpr: plan.monthlyPriceNpr,
      maxBranches: plan.maxBranches,
      maxStaff: plan.maxStaff,
      maxRooms: plan.maxRooms,
      features: { ...plan.features },
      status: planId === 'trial' ? 'trial' : prev.status === 'trial' ? 'active' : prev.status,
    }));
  };

  const handleTenantSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenantDraft.businessName.trim() || !tenantDraft.ownerEmail.trim()) return;
    setSaving(true);
    try {
      await saveTenant(tenantDraft);
      setTenantModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openNewInvoice = (tenant?: SaasTenant) => {
    const target = tenant || tenants[0];
    if (!target) {
      notify('Onboard a client first before creating an invoice.', 'amber');
      return;
    }
    const plan = SAAS_PLANS.find((p) => p.id === target.planId) || SAAS_PLANS[0];
    const amount =
      target.billingCycle === 'annual' ? plan.annualPriceNpr : target.monthlyPriceNpr || plan.monthlyPriceNpr;
    setInvDraft({
      tenantId: target.id,
      tenantName: target.businessName,
      planId: target.planId,
      billingCycle: target.billingCycle,
      periodLabel: target.billingCycle === 'annual' ? 'Annual Plan Renewal' : 'Monthly Subscription',
      amountNpr: amount,
      paymentMethod: 'fonepay',
      paymentRef: '',
      paymentProofNote: '',
      status: 'pending',
      dueDate: addDaysIso(todayIsoAd(), 7),
    });
    setInvModalOpen(true);
  };

  const handleInvSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invDraft) return;
    setSaving(true);
    try {
      await saveInvoice(invDraft);
      setInvModalOpen(false);
      setInvDraft(null);
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyInv) return;
    setSaving(true);
    try {
      await markInvoicePaid(verifyInv, {
        paymentMethod: verifyMethod,
        paymentRef: verifyRef,
        paymentProofNote: verifyNote,
      });
      setVerifyInv(null);
      setVerifyRef('');
      setVerifyNote('');
    } finally {
      setSaving(false);
    }
  };

  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();
    const summaryRows = [
      { Metric: 'Total Clients', Value: analytics.total },
      { Metric: 'Active Paying Clients', Value: analytics.activeCount },
      { Metric: 'Trial Clients', Value: analytics.trialCount },
      { Metric: 'Past Due Clients', Value: analytics.pastDueCount },
      { Metric: 'Suspended Clients', Value: analytics.suspendedCount },
      { Metric: 'Churned Clients', Value: analytics.churnedCount },
      { Metric: 'Churn Rate (%)', Value: analytics.churnRate },
      { Metric: 'MRR (NPR)', Value: analytics.mrr },
      { Metric: 'ARR (NPR)', Value: analytics.arr },
      { Metric: 'At-Risk MRR (NPR)', Value: analytics.atRiskMrr },
      { Metric: 'Collected Revenue (NPR)', Value: analytics.paidTotal },
      { Metric: 'Pending / Overdue Invoices (NPR)', Value: analytics.pendingTotal },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'MRR Summary');

    const tenantRows = tenants.map((t) => ({
      ID: t.id,
      Business: t.businessName,
      BusinessNp: t.businessNameNp || '',
      Owner: t.ownerName,
      Email: t.ownerEmail,
      Phone: t.phone,
      City: t.city,
      PAN_VAT: t.panVatNo || '',
      Type: t.propertyType,
      Plan: t.planId,
      Cycle: t.billingCycle,
      MRR_NPR: t.monthlyPriceNpr,
      Status: t.status,
      RenewalDate: t.renewalDate,
      MaxBranches: t.maxBranches,
      MaxStaff: t.maxStaff,
      MaxRooms: t.maxRooms,
      HotelPMS: t.features.hotelPms ? 'ON' : 'OFF',
      QROrdering: t.features.qrOrdering ? 'ON' : 'OFF',
      IRDAccounting: t.features.accountingIrd ? 'ON' : 'OFF',
      WhatsAppPromo: t.features.whatsappPromo ? 'ON' : 'OFF',
      Banquet: t.features.banquetEvents ? 'ON' : 'OFF',
      Storefront: t.features.onlineStorefront ? 'ON' : 'OFF',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tenantRows), 'Clients');

    const invoiceRows = invoices.map((i) => ({
      InvoiceNo: i.invoiceNo,
      Client: i.tenantName,
      Plan: i.planId,
      Cycle: i.billingCycle,
      Period: i.periodLabel,
      AmountNPR: i.amountNpr,
      Method: i.paymentMethod,
      Reference: i.paymentRef || '',
      Status: i.status,
      DueDate: i.dueDate,
      PaidAt: i.paidAt || '',
      BS_Date: i.bsDate,
      Note: i.paymentProofNote || '',
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(invoiceRows), 'Invoices');

    const planRows = analytics.byPlan.map(({ plan, count, rev }) => ({
      Plan: plan.name,
      MonthlyNPR: plan.monthlyPriceNpr,
      AnnualNPR: plan.annualPriceNpr,
      Clients: count,
      ActiveMRR_NPR: rev,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(planRows), 'Plan Breakdown');

    XLSX.writeFile(wb, `SaaS_Revenue_Report_${todayIsoAd()}.xlsx`);
    notify('Exported SaaS Revenue & Tenant Excel workbook');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#047857] mb-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Super-Admin Console · सुपर-एडमिन SaaS प्यानल
          </div>
          <h2 className="font-display text-2xl font-bold text-[#121A16]">
            Multi-Client SaaS Control Panel
          </h2>
          <p className="text-sm text-[#4B5B54]">
            Manage onboarded restaurants &amp; hotels, NPR subscriptions, Fonepay/eSewa renewals, feature toggles, and live client switching.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DCE3DF] bg-white text-xs font-semibold text-[#121A16] hover:bg-[#EFF4F1] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#047857]" />
            Export Excel
          </button>
          <button
            onClick={() => openNewInvoice()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#A7F3D0] bg-[#ECFDF5] text-xs font-semibold text-[#047857] hover:bg-[#D1FAE5] cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            New Invoice
          </button>
          <button
            onClick={openNewTenant}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Onboard Client
          </button>
        </div>
      </div>

      {/* Starter sync banner */}
      {usingStarterSaas && (
        <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5]/70 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <p className="font-semibold text-[#121A16]">
              Previewing 4 sample Nepal hospitality clients &amp; 4 NPR invoices
            </p>
            <p className="text-[#4B5B54]">
              Sync them into Firestore once so your real super-admin registry starts populated (any edit also syncs automatically).
            </p>
          </div>
          <button
            onClick={() => void seedStarterSaasData()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold hover:bg-[#065F46] cursor-pointer shrink-0"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            Sync Starter SaaS Data
          </button>
        </div>
      )}

      {/* Active Switched Client Notice */}
      {activeTenant && (
        <div className="rounded-xl border border-[#DCE3DF] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5">
            <ArrowRightLeft className="w-4 h-4 text-[#047857]" />
            <span>
              Currently previewing as <strong>{activeTenant.businessName}</strong>{' '}
              <span className="text-[#6D7D76]">
                ({activeTenant.city} · {activeTenant.planId.replace('_', ' ')} ·{' '}
                {activeTenant.status})
              </span>
              — sidebar modules reflect this client&apos;s feature flags.
            </span>
          </div>
          <button
            onClick={() => switchTenant(null)}
            className="px-3 py-1 rounded-lg border border-[#DCE3DF] font-semibold text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
          >
            Reset to Platform Default
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 bg-white border border-[#DCE3DF] p-1 rounded-xl w-fit">
        {(
          [
            ['overview', 'MRR & Analytics', LayoutDashboard],
            ['tenants', `Clients (${tenants.length})`, Building2],
            ['trials', `Trial Requests${pendingTrialCount > 0 ? ` (${pendingTrialCount})` : ''}`, MessageCircle],
            ['features', 'Feature Toggles', ToggleRight],
            ['billing', `Invoices (${invoices.length})`, CreditCard],
            ['plans', 'Plans & Pricing', Layers],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
              tab === id ? 'bg-[#047857] text-white' : 'text-[#4B5B54] hover:bg-[#F6F8F7]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & ANALYTICS */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
              <p className="text-[11px] font-medium text-[#6D7D76]">Monthly Recurring Revenue (MRR)</p>
              <p className="font-mono text-2xl font-bold text-[#047857] mt-1 tabular-nums">
                {npr(analytics.mrr)}
              </p>
              <p className="text-[11px] text-[#4B5B54] font-mono mt-1">
                ARR: {npr(analytics.arr)}
              </p>
            </div>
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
              <p className="text-[11px] font-medium text-[#6D7D76]">Active Paying / सक्रिय ग्राहक</p>
              <p className="font-mono text-2xl font-bold text-[#121A16] mt-1 tabular-nums">
                {analytics.activeCount}
                <span className="text-sm font-normal text-[#6D7D76]"> / {analytics.total}</span>
              </p>
              <p className="text-[11px] text-[#1D4ED8] mt-1">
                {analytics.trialCount} on trial · {analytics.pastDueCount} past due
              </p>
            </div>
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
              <p className="text-[11px] font-medium text-[#6D7D76]">Collected / संकलित शुल्क</p>
              <p className="font-mono text-2xl font-bold text-[#121A16] mt-1 tabular-nums">
                {npr(analytics.paidTotal)}
              </p>
              <p className="text-[11px] text-[#B45309] font-mono mt-1">
                Pending: {npr(analytics.pendingTotal)}
              </p>
            </div>
            <div className="bg-white border border-[#DCE3DF] rounded-xl p-4">
              <p className="text-[11px] font-medium text-[#6D7D76]">Churn Rate / छोड्ने दर</p>
              <p className="font-mono text-2xl font-bold text-[#121A16] mt-1 tabular-nums">
                {analytics.churnRate}%
              </p>
              <p className="text-[11px] text-[#B91C1C] mt-1">
                At-risk MRR: {npr(analytics.atRiskMrr)}
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-12 gap-5">
            {/* Plan Distribution */}
            <div className="lg:col-span-7 bg-white border border-[#DCE3DF] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-[#121A16] inline-flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-[#047857]" />
                  MRR by Subscription Plan · प्लान अनुसार आय
                </h3>
              </div>
              <div className="space-y-3">
                {analytics.byPlan.map(({ plan, count, rev }) => {
                  const pct = analytics.mrr > 0 ? Math.round((rev / analytics.mrr) * 100) : 0;
                  return (
                    <div key={plan.id} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#121A16]">
                          {plan.name}{' '}
                          <span className="font-normal text-[#6D7D76]">
                            ({count} client{count === 1 ? '' : 's'})
                          </span>
                        </span>
                        <span className="font-mono font-semibold text-[#047857] tabular-nums">
                          {npr(rev)}/mo ({pct}%)
                        </span>
                      </div>
                      <div className="h-2.5 rounded-full bg-[#EFF4F1] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#047857] transition-all"
                          style={{ width: `${Math.max(count > 0 ? 6 : 0, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#DCE3DF]">
                <p className="text-[11px] font-semibold text-[#4B5B54] mb-2">
                  Clients by City · शहर अनुसार
                </p>
                <div className="flex flex-wrap gap-2">
                  {analytics.byCity.map(([city, count]) => (
                    <span
                      key={city}
                      className="px-2.5 py-1 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] text-xs font-medium text-[#121A16]"
                    >
                      {city}: <span className="font-mono font-bold text-[#047857]">{count}</span>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Expiring Soon Renewals */}
            <div className="lg:col-span-5 bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#FFFBEB] flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-[#B45309] inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  Expiring Soon (≤ 14 Days)
                </h3>
                <span className="font-mono text-xs font-bold text-[#B45309]">
                  {analytics.expiringSoon.length}
                </span>
              </div>
              {analytics.expiringSoon.length === 0 ? (
                <p className="p-8 text-center text-xs text-[#6D7D76]">
                  All active clients have renewals safely beyond 14 days.
                </p>
              ) : (
                <div className="divide-y divide-[#DCE3DF]">
                  {analytics.expiringSoon.map((t) => {
                    const left = daysUntil(t.renewalDate);
                    const msg = `Namaste ${t.ownerName},\nReminder from ${settings.restaurantName} SaaS Support:\nYour ${t.planId.replace('_', ' ')} plan for ${t.businessName} (${npr(t.monthlyPriceNpr)}/mo) ${left < 0 ? `expired ${Math.abs(left)} days ago` : `renews in ${left} day(s)`} on ${t.renewalDate}.\nPlease share your Fonepay / eSewa payment ref after renewal.`;
                    return (
                      <div key={t.id} className="p-4 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#121A16] truncate">{t.businessName}</p>
                          <p className="font-mono text-[11px] text-[#6D7D76]">
                            {t.renewalDate} ·{' '}
                            <span className={left < 0 ? 'text-[#B91C1C] font-bold' : 'text-[#B45309] font-semibold'}>
                              {left < 0 ? `${Math.abs(left)}d overdue` : `${left}d left`}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            onClick={() => openNewInvoice(t)}
                            className="px-2.5 py-1 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] font-semibold cursor-pointer"
                          >
                            Invoice
                          </button>
                          {t.phone && (
                            <a
                              href={buildWaLink(t.phone, msg)}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded border border-[#DCE3DF] text-[#047857] hover:bg-[#ECFDF5]"
                              title="Send WhatsApp renewal reminder"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CLIENTS / TENANTS */}
      {tab === 'tenants' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-[#6D7D76] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search business, owner, email, city, or phone..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-[#DCE3DF] bg-white text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | SaasTenantStatus)}
              className="h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="trial">Trial</option>
              <option value="past_due">Past Due</option>
              <option value="suspended">Suspended</option>
              <option value="churned">Churned</option>
            </select>
            <select
              value={planFilter}
              onChange={(e) => setPlanFilter(e.target.value as 'all' | SaasPlanId)}
              className="h-10 px-3 rounded-lg border border-[#DCE3DF] bg-white text-xs font-medium"
            >
              <option value="all">All Plans</option>
              {SAAS_PLANS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {filteredTenants.map((t) => {
              const plan = SAAS_PLANS.find((p) => p.id === t.planId) || SAAS_PLANS[0];
              const isSelected = activeTenantId === t.id;
              const left = daysUntil(t.renewalDate);
              const waMsg = `Namaste ${t.ownerName},\nGreetings from Greenleaf SaaS team! Reaching out regarding ${t.businessName} (${plan.name}, renewal: ${t.renewalDate}).`;
              return (
                <div
                  key={t.id}
                  className={`bg-white rounded-xl border p-5 space-y-3 ${
                    isSelected ? 'border-[#047857] ring-1 ring-[#047857]' : 'border-[#DCE3DF]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-base text-[#121A16] truncate">
                          {t.businessName}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold uppercase ${STATUS_STYLE[t.status]}`}
                        >
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      {t.businessNameNp && (
                        <p className="text-xs text-[#047857]">{t.businessNameNp}</p>
                      )}
                      <p className="text-xs text-[#4B5B54] mt-0.5">
                        {t.ownerName} · {t.city} · <span className="capitalize">{t.propertyType}</span>
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono font-bold text-sm text-[#047857] tabular-nums">
                        {npr(t.monthlyPriceNpr)}
                        <span className="text-[10px] font-normal text-[#6D7D76]">/mo</span>
                      </p>
                      <p className="text-[11px] font-medium text-[#4B5B54]">{plan.name}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] bg-[#F6F8F7] border border-[#DCE3DF] rounded-lg p-2.5 font-mono">
                    <div>
                      <span className="text-[#6D7D76] block text-[10px]">Renewal</span>
                      <span className={left < 0 ? 'text-[#B91C1C] font-bold' : 'text-[#121A16] font-semibold'}>
                        {t.renewalDate}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#6D7D76] block text-[10px]">Branches</span>
                      <span className="font-semibold">{t.maxBranches}</span>
                    </div>
                    <div>
                      <span className="text-[#6D7D76] block text-[10px]">Staff</span>
                      <span className="font-semibold">{t.maxStaff}</span>
                    </div>
                    <div>
                      <span className="text-[#6D7D76] block text-[10px]">Rooms</span>
                      <span className="font-semibold">{t.maxRooms}</span>
                    </div>
                  </div>

                  <p className="text-[11px] text-[#6D7D76] font-mono truncate">
                    {t.ownerEmail} · {t.phone}
                    {t.panVatNo ? ` · PAN: ${t.panVatNo}` : ''}
                  </p>

                  {t.notes && <p className="text-xs text-[#4B5B54] italic">{t.notes}</p>}

                  <div className="pt-2 border-t border-[#DCE3DF] flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => switchTenant(isSelected ? null : t.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-[#047857] text-white'
                          : 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                      }`}
                    >
                      <ArrowRightLeft className="w-3 h-3" />
                      {isSelected ? 'Active View' : 'Switch Client'}
                    </button>
                    <button
                      onClick={() =>
                        void toggleTenantStatus(
                          t.id,
                          t.status === 'suspended' ? 'active' : 'suspended'
                        )
                      }
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#F6F8F7] cursor-pointer"
                    >
                      {t.status === 'suspended' ? (
                        <>
                          <PlayCircle className="w-3 h-3 text-[#047857]" /> Activate
                        </>
                      ) : (
                        <>
                          <PauseCircle className="w-3 h-3 text-[#B91C1C]" /> Suspend
                        </>
                      )}
                    </button>
                    <button
                      onClick={() => openNewInvoice(t)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#F6F8F7] cursor-pointer"
                    >
                      <Receipt className="w-3 h-3 text-[#047857]" /> Invoice
                    </button>
                    {t.phone && (
                      <a
                        href={buildWaLink(t.phone, waMsg)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1.5 rounded-lg border border-[#DCE3DF] text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-[#ECFDF5] text-[#047857]"
                      >
                        <MessageCircle className="w-3 h-3" /> WA
                      </a>
                    )}
                    <button
                      onClick={() => openEditTenant(t)}
                      className="p-1.5 rounded-lg border border-[#DCE3DF] text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
                      title="Edit client"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => void deleteTenant(t.id)}
                      className="p-1.5 rounded-lg border border-[#DCE3DF] text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                      title="Remove client"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: FEATURE TOGGLES MATRIX */}
      {tab === 'features' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
          <div className="px-5 py-4 border-b border-[#DCE3DF]">
            <h3 className="font-display font-bold text-sm text-[#121A16]">
              Per-Client Module Access Matrix · फिचर नियन्त्रण तालिका
            </h3>
            <p className="text-xs text-[#6D7D76]">
              Toggle modules on or off per client in real time. Switching into a client immediately applies these module rules in the sidebar.
            </p>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                <th className="px-4 py-3 text-left font-semibold">Client / Business</th>
                <th className="px-3 py-3 text-left font-semibold">Plan</th>
                {FEATURE_META.map((f) => (
                  <th key={f.key} className="px-3 py-3 text-center font-semibold">
                    {f.short}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DF]">
              {tenants.map((t) => (
                <tr key={t.id} className="hover:bg-[#F6F8F7]/60">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#121A16]">{t.businessName}</p>
                    <p className="text-[11px] text-[#6D7D76]">
                      {t.city} · {t.maxBranches}B / {t.maxStaff}S / {t.maxRooms}R
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <span className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${STATUS_STYLE[t.status]}`}>
                      {t.planId.replace('_', ' ')}
                    </span>
                  </td>
                  {FEATURE_META.map((f) => {
                    const enabled = t.features[f.key];
                    return (
                      <td key={f.key} className="px-3 py-3 text-center">
                        <button
                          onClick={() => void toggleTenantFeature(t.id, f.key, !enabled)}
                          title={`${f.label}: ${enabled ? 'ON' : 'OFF'}`}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            enabled
                              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                              : 'bg-[#F3F4F6] border-[#D1D5DB] text-[#6B7280]'
                          }`}
                        >
                          {enabled ? (
                            <ToggleRight className="w-3.5 h-3.5" />
                          ) : (
                            <ToggleLeft className="w-3.5 h-3.5" />
                          )}
                          {enabled ? 'ON' : 'OFF'}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 4: BILLING & RENEWAL INVOICES */}
      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {(['all', 'pending', 'overdue', 'paid', 'void'] as const).map((st) => (
                <button
                  key={st}
                  onClick={() => setInvStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold capitalize cursor-pointer ${
                    invStatusFilter === st
                      ? 'bg-[#121A16] text-white border-[#121A16]'
                      : 'bg-white border-[#DCE3DF] text-[#4B5B54]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <button
              onClick={() => openNewInvoice()}
              className="px-3.5 py-2 rounded-lg bg-[#047857] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Renewal Invoice
            </button>
          </div>

          <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F6F8F7] border-b border-[#DCE3DF] text-[#4B5B54]">
                  <th className="px-4 py-3 text-left font-semibold">Invoice</th>
                  <th className="px-3 py-3 text-left font-semibold">Client</th>
                  <th className="px-3 py-3 text-left font-semibold">Period</th>
                  <th className="px-3 py-3 text-left font-semibold">Method / Ref</th>
                  <th className="px-3 py-3 text-right font-semibold">Amount</th>
                  <th className="px-3 py-3 text-center font-semibold">Status</th>
                  <th className="px-4 py-3 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE3DF]">
                {filteredInvoices.map((inv) => {
                  const tenant = tenants.find((t) => t.id === inv.tenantId);
                  const waText = `Namaste ${tenant?.ownerName || inv.tenantName},\nSaaS Renewal Invoice: ${inv.invoiceNo}\nPlan: ${inv.planId.replace('_', ' ')} (${inv.billingCycle})\nAmount: ${npr(inv.amountNpr)}\nDue Date: ${inv.dueDate}\nPay via Fonepay / eSewa / Bank and reply with reference ID.`;
                  return (
                    <tr key={inv.id} className="hover:bg-[#F6F8F7]/60">
                      <td className="px-4 py-3 font-mono font-semibold text-[#121A16]">
                        {inv.invoiceNo}
                        <span className="block text-[10px] font-normal text-[#6D7D76]">
                          BS {inv.bsDate}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-medium text-[#121A16]">
                        {inv.tenantName}
                        <span className="block text-[10px] text-[#6D7D76] uppercase">
                          {inv.planId.replace('_', ' ')} · {inv.billingCycle}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {inv.periodLabel}
                        <span className="block text-[10px] font-mono text-[#6D7D76]">
                          Due {inv.dueDate}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono">
                        <span className="uppercase font-semibold">{inv.paymentMethod}</span>
                        {inv.paymentRef && (
                          <span className="block text-[10px] text-[#047857]">{inv.paymentRef}</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-bold text-[#121A16] tabular-nums">
                        {npr(inv.amountNpr)}
                      </td>
                      <td className="px-3 py-3 text-center">
                        <span
                          className={`px-2 py-0.5 rounded border text-[10px] font-semibold uppercase ${INVOICE_STYLE[inv.status]}`}
                        >
                          {inv.status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {inv.status !== 'paid' && inv.status !== 'void' && (
                            <button
                              onClick={() => {
                                setVerifyInv(inv);
                                setVerifyMethod(inv.paymentMethod);
                                setVerifyRef(inv.paymentRef || '');
                                setVerifyNote(inv.paymentProofNote || '');
                              }}
                              className="px-2.5 py-1 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#047857] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Mark Paid
                            </button>
                          )}
                          <button
                            onClick={() => setPrintInv(inv)}
                            className="p-1.5 rounded border border-[#DCE3DF] text-[#4B5B54] hover:bg-[#F6F8F7] cursor-pointer"
                            title="Print Invoice"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {tenant?.phone && (
                            <a
                              href={buildWaLink(tenant.phone, waText)}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded border border-[#DCE3DF] text-[#047857] hover:bg-[#ECFDF5]"
                              title="Share on WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            onClick={() => void deleteInvoice(inv.id)}
                            className="p-1.5 rounded border border-[#DCE3DF] text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                            title="Delete Invoice"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: PLANS & PRICING */}
      {tab === 'plans' && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {SAAS_PLANS.map((plan) => {
            const count = tenants.filter((t) => t.planId === plan.id).length;
            return (
              <div
                key={plan.id}
                className={`bg-white rounded-xl border p-5 flex flex-col justify-between gap-4 ${
                  plan.id === 'hotel_suite' ? 'border-[#047857] ring-1 ring-[#047857]' : 'border-[#DCE3DF]'
                }`}
              >
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="font-display font-bold text-base text-[#121A16]">
                        {plan.name}
                      </h3>
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#047857]">
                        {count}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#047857]">{plan.nameNp}</p>
                    <p className="text-xs text-[#6D7D76] mt-1">{plan.tagline}</p>
                  </div>

                  <div className="pt-2 border-t border-[#DCE3DF]">
                    <p className="font-mono text-2xl font-bold text-[#121A16] tabular-nums">
                      {plan.monthlyPriceNpr === 0 ? 'Free' : npr(plan.monthlyPriceNpr)}
                      {plan.monthlyPriceNpr > 0 && (
                        <span className="text-xs font-normal text-[#6D7D76]">/mo</span>
                      )}
                    </p>
                    {plan.annualPriceNpr > 0 && (
                      <p className="text-[11px] font-mono text-[#047857]">
                        {npr(plan.annualPriceNpr)}/yr (2 months free)
                      </p>
                    )}
                  </div>

                  <div className="text-[11px] space-y-1 text-[#4B5B54] font-mono">
                    <p>Branches: {plan.maxBranches}</p>
                    <p>Staff accounts: {plan.maxStaff}</p>
                    <p>Hotel rooms: {plan.maxRooms || '—'}</p>
                  </div>

                  <ul className="space-y-1 pt-2 border-t border-[#DCE3DF] text-[11px]">
                    {FEATURE_META.map((f) => (
                      <li
                        key={f.key}
                        className={
                          plan.features[f.key] ? 'text-[#047857] font-medium' : 'text-[#9CA3AF] line-through'
                        }
                      >
                        {plan.features[f.key] ? '✓' : '—'} {f.label}
                      </li>
                    ))}
                  </ul>
                </div>

                <button
                  onClick={() => {
                    const next = emptyTenantForm();
                    next.planId = plan.id;
                    next.monthlyPriceNpr = plan.monthlyPriceNpr;
                    next.maxBranches = plan.maxBranches;
                    next.maxStaff = plan.maxStaff;
                    next.maxRooms = plan.maxRooms;
                    next.features = { ...plan.features };
                    next.status = plan.id === 'trial' ? 'trial' : 'active';
                    setTenantDraft(next);
                    setTenantModalOpen(true);
                  }}
                  className="w-full py-2 rounded-lg border border-[#047857] text-[#047857] text-xs font-semibold hover:bg-[#ECFDF5] cursor-pointer"
                >
                  Onboard on {plan.name}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* TAB: TRIAL REQUESTS (FROM PUBLIC PRICING PAGE) */}
      {tab === 'trials' && (
        <div className="bg-white border border-[#DCE3DF] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#EFF4F1] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#121A16]">
                Incoming 14-Day Free Trial Requests
              </h3>
              <p className="text-[11px] text-[#6D7D76]">
                Live submissions from your public SaaS Pricing page. Approve to auto-create a 14-day trial tenant.
              </p>
            </div>
            <span className="font-mono text-xs font-semibold text-[#047857]">
              {pendingTrialCount} pending · {trialRequests.length} total
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="bg-[#F6F8F7] text-[#4B5B54]">
                <tr>
                  <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Business / City</th>
                  <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Owner / Contact</th>
                  <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Plan / Cycle</th>
                  <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Notes</th>
                  <th className="px-4 py-2.5 text-left border-b border-[#DCE3DF]">Status</th>
                  <th className="px-4 py-2.5 text-right border-b border-[#DCE3DF]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {trialRequests.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-[#6D7D76]">
                      No trial requests submitted yet. Share your public SaaS Pricing page from the storefront footer.
                    </td>
                  </tr>
                ) : (
                  trialRequests.map((req) => (
                    <tr key={req.id} className="border-b last:border-b-0 border-[#DCE3DF] hover:bg-[#F6F8F7]">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#121A16]">{req.businessName}</p>
                        <p className="text-[11px] text-[#6D7D76]">{req.city} · {req.propertyType}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-[#121A16]">{req.ownerName}</p>
                        <p className="text-[11px] font-mono text-[#4B5B54]">{req.phone} · {req.email}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#047857] capitalize">{req.planId.replace('_', ' ')}</p>
                        <p className="text-[11px] text-[#6D7D76] capitalize">{req.billingCycle}</p>
                      </td>
                      <td className="px-4 py-3 text-[#4B5B54] max-w-[200px] truncate">{req.notes || '—'}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                            req.status === 'approved'
                              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                              : req.status === 'dismissed'
                                ? 'bg-[#F3F4F6] border-[#D1D5DB] text-[#4B5563]'
                                : 'bg-[#EFF6FF] border-[#BFDBFE] text-[#1D4ED8]'
                          }`}
                        >
                          {req.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={buildWaLink(
                              req.phone,
                              `Namaste ${req.ownerName}! Thank you for requesting a 14-day free trial for ${req.businessName} on ${req.planId.replace('_', ' ')}. When can we schedule your 10-minute setup?`
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 rounded border border-[#A7F3D0] bg-[#ECFDF5] text-[#047857] hover:bg-[#047857] hover:text-white"
                            title="WhatsApp lead"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                          {req.status === 'pending' && (
                            <>
                              <button
                                onClick={() => void approveTrialRequest(req)}
                                className="px-2.5 py-1.5 rounded bg-[#047857] text-white text-[11px] font-semibold hover:bg-[#065F46] cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                onClick={() => void dismissTrialRequest(req)}
                                className="px-2 py-1.5 rounded border border-[#DCE3DF] text-[#6D7D76] hover:bg-[#FEF2F2] hover:text-[#B91C1C] text-[11px] cursor-pointer"
                              >
                                Dismiss
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ONBOARD / EDIT CLIENT MODAL */}
      {tenantModalOpen && (
        <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-[#DCE3DF] overflow-hidden my-auto">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121A16]">
                {tenantDraft.id ? 'Edit SaaS Client' : 'Onboard New Restaurant / Hotel Client'}
              </h3>
              <button onClick={() => setTenantModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleTenantSubmit(e)} className="p-5 grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Business Name *</label>
                <input
                  required
                  value={tenantDraft.businessName}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, businessName: e.target.value })}
                  placeholder="e.g. Fewa Lake Lodge"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Business Name (नेपाली)</label>
                <input
                  value={tenantDraft.businessNameNp || ''}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, businessNameNp: e.target.value })}
                  placeholder="नेपाली नाम"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Owner Name *</label>
                <input
                  required
                  value={tenantDraft.ownerName}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, ownerName: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Owner Email *</label>
                <input
                  required
                  type="email"
                  value={tenantDraft.ownerEmail}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, ownerEmail: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Phone / WhatsApp *</label>
                <input
                  required
                  value={tenantDraft.phone}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, phone: e.target.value })}
                  placeholder="98XXXXXXXX"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">City / शहर *</label>
                <input
                  required
                  value={tenantDraft.city}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, city: e.target.value })}
                  placeholder="Kathmandu / Pokhara / Chitwan"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">PAN / VAT No.</label>
                <input
                  value={tenantDraft.panVatNo || ''}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, panVatNo: e.target.value })}
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Property Type</label>
                <select
                  value={tenantDraft.propertyType}
                  onChange={(e) =>
                    setTenantDraft({ ...tenantDraft, propertyType: e.target.value as PropertyMode })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  <option value="both">Restaurant + Hotel</option>
                  <option value="restaurant">Restaurant / Cafe Only</option>
                  <option value="hotel">Hotel / Lodge Only</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Subscription Plan</label>
                <select
                  value={tenantDraft.planId}
                  onChange={(e) => applyPlanToDraft(e.target.value as SaasPlanId)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  {SAAS_PLANS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.monthlyPriceNpr === 0 ? 'Free' : `${npr(p.monthlyPriceNpr)}/mo`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Status</label>
                <select
                  value={tenantDraft.status}
                  onChange={(e) =>
                    setTenantDraft({ ...tenantDraft, status: e.target.value as SaasTenantStatus })
                  }
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  <option value="trial">Trial</option>
                  <option value="active">Active</option>
                  <option value="past_due">Past Due</option>
                  <option value="suspended">Suspended</option>
                  <option value="churned">Churned</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Billing Cycle &amp; MRR (NPR)</label>
                <div className="flex gap-1.5">
                  <select
                    value={tenantDraft.billingCycle}
                    onChange={(e) =>
                      setTenantDraft({ ...tenantDraft, billingCycle: e.target.value as SaasBillingCycle })
                    }
                    className="w-28 h-9 px-2 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="annual">Annual</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={tenantDraft.monthlyPriceNpr}
                    onChange={(e) =>
                      setTenantDraft({ ...tenantDraft, monthlyPriceNpr: Number(e.target.value) || 0 })
                    }
                    className="flex-1 h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Renewal Date</label>
                <input
                  required
                  type="date"
                  value={tenantDraft.renewalDate}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, renewalDate: e.target.value })}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Max Branches</label>
                  <input
                    type="number"
                    min={1}
                    value={tenantDraft.maxBranches}
                    onChange={(e) =>
                      setTenantDraft({ ...tenantDraft, maxBranches: Number(e.target.value) || 1 })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Max Staff</label>
                  <input
                    type="number"
                    min={1}
                    value={tenantDraft.maxStaff}
                    onChange={(e) =>
                      setTenantDraft({ ...tenantDraft, maxStaff: Number(e.target.value) || 5 })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Max Rooms</label>
                  <input
                    type="number"
                    min={0}
                    value={tenantDraft.maxRooms}
                    onChange={(e) =>
                      setTenantDraft({ ...tenantDraft, maxRooms: Number(e.target.value) || 0 })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-medium text-[#4B5B54] mb-1">Internal Notes</label>
                <input
                  value={tenantDraft.notes || ''}
                  onChange={(e) => setTenantDraft({ ...tenantDraft, notes: e.target.value })}
                  placeholder="Onboarding notes, custom deal, or contact person..."
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
                />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTenantModalOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[#DCE3DF] font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : tenantDraft.id ? 'Save Client Changes' : 'Create Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE INVOICE MODAL */}
      {invModalOpen && invDraft && (
        <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#121A16]">
                Create Subscription Invoice
              </h3>
              <button onClick={() => setInvModalOpen(false)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleInvSubmit(e)} className="p-5 space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Client</label>
                <select
                  value={invDraft.tenantId}
                  onChange={(e) => {
                    const t = tenants.find((x) => x.id === e.target.value);
                    if (!t) return;
                    const p = SAAS_PLANS.find((pl) => pl.id === t.planId) || SAAS_PLANS[0];
                    setInvDraft({
                      ...invDraft,
                      tenantId: t.id,
                      tenantName: t.businessName,
                      planId: t.planId,
                      billingCycle: t.billingCycle,
                      amountNpr:
                        t.billingCycle === 'annual' ? p.annualPriceNpr : t.monthlyPriceNpr || p.monthlyPriceNpr,
                    });
                  }}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.businessName} ({t.city})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Amount (NPR)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={invDraft.amountNpr}
                    onChange={(e) =>
                      setInvDraft({ ...invDraft, amountNpr: Number(e.target.value) || 0 })
                    }
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#4B5B54] mb-1">Due Date</label>
                  <input
                    type="date"
                    required
                    value={invDraft.dueDate}
                    onChange={(e) => setInvDraft({ ...invDraft, dueDate: e.target.value })}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                  />
                </div>
              </div>
              <input
                value={invDraft.periodLabel}
                onChange={(e) => setInvDraft({ ...invDraft, periodLabel: e.target.value })}
                placeholder="Period label (e.g. Monthly Renewal — Poush 2083)"
                className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={invDraft.paymentMethod}
                  onChange={(e) =>
                    setInvDraft({ ...invDraft, paymentMethod: e.target.value as SaasPaymentMethod })
                  }
                  className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-[#F6F8F7]"
                >
                  <option value="fonepay">Fonepay QR</option>
                  <option value="esewa">eSewa</option>
                  <option value="khalti">Khalti</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="cash">Cash</option>
                </select>
                <input
                  value={invDraft.paymentRef || ''}
                  onChange={(e) => setInvDraft({ ...invDraft, paymentRef: e.target.value })}
                  placeholder="Ref / TXN ID (optional)"
                  className="h-9 px-2.5 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
              >
                {saving ? 'Creating...' : 'Save Renewal Invoice'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* VERIFY FONEPAY / ESEWA PAYMENT MODAL */}
      {verifyInv && (
        <div className="fixed inset-0 z-[70] bg-[#121A16]/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-xl border border-[#DCE3DF] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE3DF] bg-[#ECFDF5] flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-[#047857]">
                Verify Payment — {verifyInv.invoiceNo}
              </h3>
              <button onClick={() => setVerifyInv(null)} className="cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleVerifyPaid(e)} className="p-5 space-y-3 text-xs">
              <div className="p-3 rounded-lg bg-[#F6F8F7] border border-[#DCE3DF] flex justify-between">
                <span>{verifyInv.tenantName}</span>
                <span className="font-mono font-bold text-[#047857]">{npr(verifyInv.amountNpr)}</span>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">Payment Method</label>
                <select
                  value={verifyMethod}
                  onChange={(e) => setVerifyMethod(e.target.value as SaasPaymentMethod)}
                  className="w-full h-9 px-2.5 rounded-lg border border-[#DCE3DF] bg-white"
                >
                  <option value="fonepay">Fonepay QR</option>
                  <option value="esewa">eSewa</option>
                  <option value="khalti">Khalti</option>
                  <option value="bank">Bank Transfer</option>
                  <option value="cash">Cash</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#4B5B54] mb-1">
                  Transaction / Reference ID (Proof) *
                </label>
                <input
                  required
                  value={verifyRef}
                  onChange={(e) => setVerifyRef(e.target.value)}
                  placeholder="e.g. FP-99881122 or ESW-442190"
                  className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF] font-mono"
                />
              </div>
              <input
                value={verifyNote}
                onChange={(e) => setVerifyNote(e.target.value)}
                placeholder="Proof verification note (optional)..."
                className="w-full h-9 px-3 rounded-lg border border-[#DCE3DF]"
              />
              <p className="text-[11px] text-[#6D7D76]">
                Marking paid automatically sets the client to <strong>Active</strong> and extends renewal by{' '}
                {verifyInv.billingCycle === 'annual' ? '365 days' : '30 days'}.
              </p>
              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-lg bg-[#047857] text-white font-semibold hover:bg-[#065F46] cursor-pointer"
              >
                {saving ? 'Verifying...' : 'Confirm Paid & Extend Renewal'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* PRINTABLE A4 SAAS RENEWAL INVOICE */}
      {printInv && (
        <div className="fixed inset-0 z-[75] bg-[#121A16]/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl bg-white rounded-xl border border-[#DCE3DF] overflow-hidden my-auto">
            <div className="px-5 py-3 border-b border-[#DCE3DF] bg-[#F6F8F7] flex items-center justify-between print:hidden">
              <h3 className="font-display font-bold text-sm">SaaS Invoice — {printInv.invoiceNo}</h3>
              <div className="flex gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" /> Print A4
                </button>
                <button onClick={() => setPrintInv(null)} className="p-1.5 cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-8 space-y-6 text-[#121A16] print-area">
              <div className="flex justify-between items-start border-b-2 border-[#121A16] pb-4">
                <div>
                  <h1 className="font-display text-2xl font-bold">{settings.restaurantName} SaaS</h1>
                  <p className="text-xs text-[#4B5B54]">{settings.address}</p>
                  {settings.taxId && (
                    <p className="text-xs font-mono text-[#4B5B54]">PAN/VAT: {settings.taxId}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="font-display text-sm font-bold uppercase text-[#047857]">
                    Subscription Invoice
                  </p>
                  <p className="font-mono text-xs font-bold">{printInv.invoiceNo}</p>
                  <p className="font-mono text-[11px] text-[#4B5B54]">
                    BS {printInv.bsDate} · AD {adToBs(printInv.createdAt).iso ? printInv.dueDate : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs">
                <div>
                  <p className="text-[10px] uppercase font-bold text-[#6D7D76]">Billed To</p>
                  <p className="font-semibold text-sm mt-0.5">{printInv.tenantName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] uppercase font-bold text-[#6D7D76]">Status / Method</p>
                  <p className="font-mono font-bold uppercase mt-0.5">
                    {printInv.status} · {printInv.paymentMethod}
                  </p>
                  {printInv.paymentRef && (
                    <p className="font-mono text-[11px] text-[#047857]">Ref: {printInv.paymentRef}</p>
                  )}
                </div>
              </div>

              <table className="w-full text-xs border border-[#DCE3DF]">
                <thead className="bg-[#F6F8F7] border-b border-[#DCE3DF]">
                  <tr>
                    <th className="px-3 py-2 text-left">Description</th>
                    <th className="px-3 py-2 text-left">Cycle</th>
                    <th className="px-3 py-2 text-right">Amount (NPR)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="px-3 py-3">
                      <p className="font-semibold">{printInv.periodLabel}</p>
                      <p className="text-[11px] text-[#6D7D76] uppercase">
                        Plan: {printInv.planId.replace('_', ' ')}
                      </p>
                    </td>
                    <td className="px-3 py-3 capitalize">{printInv.billingCycle}</td>
                    <td className="px-3 py-3 text-right font-mono font-bold">
                      {npr(printInv.amountNpr)}
                    </td>
                  </tr>
                </tbody>
                <tfoot className="border-t-2 border-[#121A16] bg-[#F6F8F7]">
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5 text-right font-bold">
                      Total Due (13% VAT Inclusive)
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-sm text-[#047857]">
                      {npr(printInv.amountNpr)}
                    </td>
                  </tr>
                </tfoot>
              </table>

              <p className="text-[11px] text-[#6D7D76] text-center border-t border-dashed border-[#DCE3DF] pt-3">
                Payment accepted via Fonepay QR, eSewa, Khalti, or Bank Transfer.
                {settings.esewaId ? ` eSewa ID: ${settings.esewaId}` : ''}
                {settings.bankAccountInfo ? ` · ${settings.bankAccountInfo}` : ''}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
