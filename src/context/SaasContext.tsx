import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  collection,
  db,
  deleteDoc,
  doc,
  handleFirestoreError,
  limit,
  onSnapshot,
  OperationType,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from '../firebase';
import { useRestaurant } from './RestaurantContext';
import {
  SAAS_PLANS,
  type SaasBillingCycle,
  type SaasFeatureFlags,
  type SaasInvoice,
  type SaasPaymentMethod,
  type SaasPlanId,
  type SaasTenant,
  type SaasTenantStatus,
  type SaasTrialRequest,
} from '../types';
import { STARTER_SAAS_INVOICES, STARTER_SAAS_TENANTS } from '../data/starterSaas';
import { addDaysIso, todayIsoAd } from '../utils/hotel';
import { adToBs } from '../utils/nepal';

const ACTIVE_TENANT_STORAGE_KEY = 'greenleaf_saas_active_tenant_id';

function toDate(value: unknown): Date {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

function slugify(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return cleaned || `tenant-${Date.now().toString(36)}`;
}

function sanitizeId(raw: string, prefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `${prefix}_${Date.now().toString(36).toUpperCase()}`;
}

export interface SaveTenantInput {
  id?: string;
  businessName: string;
  businessNameNp?: string;
  ownerName: string;
  ownerEmail: string;
  phone: string;
  city: string;
  panVatNo?: string;
  propertyType: SaasTenant['propertyType'];
  planId: SaasPlanId;
  billingCycle: SaasBillingCycle;
  monthlyPriceNpr: number;
  status: SaasTenantStatus;
  trialEndsAt?: string;
  renewalDate: string;
  maxBranches: number;
  maxStaff: number;
  maxRooms: number;
  features: SaasFeatureFlags;
  notes?: string;
}

export interface SaveInvoiceInput {
  id?: string;
  invoiceNo?: string;
  tenantId: string;
  tenantName: string;
  planId: SaasPlanId;
  billingCycle: SaasBillingCycle;
  periodLabel: string;
  amountNpr: number;
  paymentMethod: SaasPaymentMethod;
  paymentRef?: string;
  paymentProofNote?: string;
  status: SaasInvoice['status'];
  dueDate: string;
  paidAt?: string;
}

export interface SubmitTrialRequestInput {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  city: string;
  propertyType: 'restaurant' | 'hotel' | 'both';
  planId: SaasPlanId;
  billingCycle: SaasBillingCycle;
  notes?: string;
}

interface SaasContextValue {
  tenants: SaasTenant[];
  invoices: SaasInvoice[];
  trialRequests: SaasTrialRequest[];
  usingStarterSaas: boolean;
  loadingSaas: boolean;
  activeTenantId: string | null;
  activeTenant: SaasTenant | null;
  switchTenant: (tenantId: string | null) => void;
  saveTenant: (input: SaveTenantInput) => Promise<void>;
  toggleTenantStatus: (tenantId: string, status: SaasTenantStatus) => Promise<void>;
  toggleTenantFeature: (
    tenantId: string,
    feature: keyof SaasFeatureFlags,
    enabled: boolean
  ) => Promise<void>;
  deleteTenant: (tenantId: string) => Promise<void>;
  saveInvoice: (input: SaveInvoiceInput) => Promise<void>;
  markInvoicePaid: (
    invoice: SaasInvoice,
    opts: { paymentMethod: SaasPaymentMethod; paymentRef?: string; paymentProofNote?: string }
  ) => Promise<void>;
  deleteInvoice: (invoiceId: string) => Promise<void>;
  submitTrialRequest: (input: SubmitTrialRequestInput) => Promise<{ ok: boolean; id?: string; error?: string }>;
  approveTrialRequest: (req: SaasTrialRequest) => Promise<void>;
  dismissTrialRequest: (req: SaasTrialRequest) => Promise<void>;
  seedStarterSaasData: () => Promise<void>;
  isFeatureEnabled: (feature: keyof SaasFeatureFlags) => boolean;
}

const SaasContext = createContext<SaasContextValue | null>(null);

export function SaasProvider({ children }: { children: ReactNode }) {
  const { isBootstrappedOwner, notify } = useRestaurant();

  const [cloudTenants, setCloudTenants] = useState<SaasTenant[]>([]);
  const [cloudInvoices, setCloudInvoices] = useState<SaasInvoice[]>([]);
  const [cloudTrialRequests, setCloudTrialRequests] = useState<SaasTrialRequest[]>([]);
  const [loadedTenants, setLoadedTenants] = useState(false);
  const [loadedInvoices, setLoadedInvoices] = useState(false);

  const [activeTenantId, setActiveTenantId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(ACTIVE_TENANT_STORAGE_KEY) || null;
    } catch {
      return null;
    }
  });

  // Subscribe ONLY when verified super-admin owner is signed in
  useEffect(() => {
    if (!isBootstrappedOwner) {
      setCloudTenants([]);
      setCloudInvoices([]);
      setCloudTrialRequests([]);
      setLoadedTenants(false);
      setLoadedInvoices(false);
      return;
    }

    const unsubTenants = onSnapshot(
      query(collection(db, 'saasTenants'), limit(200)),
      (snap) => {
        const rows: SaasTenant[] = snap.docs.map((d) => {
          const data = d.data();
          const plan = SAAS_PLANS.find((p) => p.id === data.planId) || SAAS_PLANS[0];
          const rawFeat = (data.features || {}) as Partial<SaasFeatureFlags>;
          return {
            id: d.id,
            slug: String(data.slug || slugify(String(data.businessName || d.id))),
            businessName: String(data.businessName || ''),
            businessNameNp: data.businessNameNp ? String(data.businessNameNp) : undefined,
            ownerName: String(data.ownerName || ''),
            ownerEmail: String(data.ownerEmail || ''),
            phone: String(data.phone || ''),
            city: String(data.city || 'Kathmandu'),
            panVatNo: data.panVatNo ? String(data.panVatNo) : undefined,
            propertyType:
              data.propertyType === 'restaurant' || data.propertyType === 'hotel'
                ? data.propertyType
                : 'both',
            planId: plan.id,
            billingCycle: data.billingCycle === 'annual' ? 'annual' : 'monthly',
            monthlyPriceNpr: Number(data.monthlyPriceNpr ?? plan.monthlyPriceNpr),
            status:
              data.status === 'trial' ||
              data.status === 'active' ||
              data.status === 'past_due' ||
              data.status === 'suspended' ||
              data.status === 'churned'
                ? data.status
                : 'trial',
            trialEndsAt: data.trialEndsAt ? String(data.trialEndsAt) : undefined,
            renewalDate: String(data.renewalDate || addDaysIso(todayIsoAd(), 14)),
            maxBranches: Number(data.maxBranches ?? plan.maxBranches),
            maxStaff: Number(data.maxStaff ?? plan.maxStaff),
            maxRooms: Number(data.maxRooms ?? plan.maxRooms),
            features: {
              hotelPms: Boolean(rawFeat.hotelPms ?? plan.features.hotelPms),
              qrOrdering: Boolean(rawFeat.qrOrdering ?? plan.features.qrOrdering),
              accountingIrd: Boolean(rawFeat.accountingIrd ?? plan.features.accountingIrd),
              whatsappPromo: Boolean(rawFeat.whatsappPromo ?? plan.features.whatsappPromo),
              banquetEvents: Boolean(rawFeat.banquetEvents ?? plan.features.banquetEvents),
              onlineStorefront: Boolean(rawFeat.onlineStorefront ?? plan.features.onlineStorefront),
            },
            notes: data.notes ? String(data.notes) : undefined,
            createdAt: toDate(data.createdAt),
            updatedAt: toDate(data.updatedAt),
          };
        });
        rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setCloudTenants(rows);
        setLoadedTenants(true);
      },
      (err) => {
        setLoadedTenants(true);
        try {
          handleFirestoreError(err, OperationType.LIST, 'saasTenants');
        } catch {
          // Logged in handleFirestoreError; avoid unhandled snapshot crash
        }
      }
    );

    const unsubInvoices = onSnapshot(
      query(collection(db, 'saasInvoices'), limit(300)),
      (snap) => {
        const rows: SaasInvoice[] = snap.docs.map((d) => {
          const data = d.data();
          const plan = SAAS_PLANS.find((p) => p.id === data.planId) || SAAS_PLANS[0];
          return {
            id: d.id,
            invoiceNo: String(data.invoiceNo || d.id),
            tenantId: String(data.tenantId || ''),
            tenantName: String(data.tenantName || ''),
            planId: plan.id,
            billingCycle: data.billingCycle === 'annual' ? 'annual' : 'monthly',
            periodLabel: String(data.periodLabel || 'Subscription Renewal'),
            amountNpr: Number(data.amountNpr ?? 0),
            paymentMethod:
              data.paymentMethod === 'fonepay' ||
              data.paymentMethod === 'esewa' ||
              data.paymentMethod === 'khalti' ||
              data.paymentMethod === 'bank' ||
              data.paymentMethod === 'cash'
                ? data.paymentMethod
                : 'fonepay',
            paymentRef: data.paymentRef ? String(data.paymentRef) : undefined,
            paymentProofNote: data.paymentProofNote ? String(data.paymentProofNote) : undefined,
            status:
              data.status === 'paid' ||
              data.status === 'overdue' ||
              data.status === 'void'
                ? data.status
                : 'pending',
            dueDate: String(data.dueDate || todayIsoAd()),
            paidAt: data.paidAt ? String(data.paidAt) : undefined,
            bsDate: String(data.bsDate || adToBs(new Date()).iso),
            createdAt: toDate(data.createdAt),
          };
        });
        rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setCloudInvoices(rows);
        setLoadedInvoices(true);
      },
      (err) => {
        setLoadedInvoices(true);
        try {
          handleFirestoreError(err, OperationType.LIST, 'saasInvoices');
        } catch {
          // Logged in handleFirestoreError
        }
      }
    );

    const unsubTrials = onSnapshot(
      query(collection(db, 'saasTrialRequests'), limit(100)),
      (snap) => {
        const rows: SaasTrialRequest[] = snap.docs.map((d) => {
          const data = d.data();
          const plan = SAAS_PLANS.find((p) => p.id === data.planId) || SAAS_PLANS[1];
          return {
            id: d.id,
            businessName: String(data.businessName || ''),
            ownerName: String(data.ownerName || ''),
            phone: String(data.phone || ''),
            email: String(data.email || ''),
            city: String(data.city || 'Kathmandu'),
            propertyType:
              data.propertyType === 'restaurant' || data.propertyType === 'hotel'
                ? data.propertyType
                : 'both',
            planId: plan.id,
            billingCycle: data.billingCycle === 'annual' ? 'annual' : 'monthly',
            notes: data.notes ? String(data.notes) : undefined,
            status:
              data.status === 'approved' || data.status === 'dismissed'
                ? data.status
                : 'pending',
            convertedTenantId: data.convertedTenantId ? String(data.convertedTenantId) : undefined,
            createdAt: toDate(data.createdAt),
          };
        });
        rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        setCloudTrialRequests(rows);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'saasTrialRequests');
        } catch {
          // Logged in handleFirestoreError
        }
      }
    );

    return () => {
      unsubTenants();
      unsubInvoices();
      unsubTrials();
    };
  }, [isBootstrappedOwner]);

  const usingStarterSaas = isBootstrappedOwner && loadedTenants && cloudTenants.length === 0;
  const tenants = usingStarterSaas ? STARTER_SAAS_TENANTS : cloudTenants;
  const invoices =
    usingStarterSaas && cloudInvoices.length === 0 ? STARTER_SAAS_INVOICES : cloudInvoices;

  const activeTenant = useMemo(
    () => (activeTenantId ? tenants.find((t) => t.id === activeTenantId) || null : null),
    [activeTenantId, tenants]
  );

  const switchTenant = useCallback(
    (tenantId: string | null) => {
      setActiveTenantId(tenantId);
      try {
        if (tenantId) {
          localStorage.setItem(ACTIVE_TENANT_STORAGE_KEY, tenantId);
        } else {
          localStorage.removeItem(ACTIVE_TENANT_STORAGE_KEY);
        }
      } catch {
        // Ignore storage quota issues
      }
      if (tenantId) {
        const match = tenants.find((t) => t.id === tenantId);
        notify(`Switched client view: ${match?.businessName || tenantId}`);
      } else {
        notify('Returned to Platform Default view');
      }
    },
    [tenants, notify]
  );

  const buildTenantPayload = (input: SaveTenantInput, existing?: SaasTenant) => {
    const payload: Record<string, unknown> = {
      slug: existing?.slug || slugify(input.businessName),
      businessName: input.businessName.trim().slice(0, 100),
      ownerName: input.ownerName.trim().slice(0, 80),
      ownerEmail: input.ownerEmail.trim().toLowerCase().slice(0, 120),
      phone: input.phone.trim().slice(0, 32),
      city: input.city.trim().slice(0, 60) || 'Kathmandu',
      propertyType: input.propertyType,
      planId: input.planId,
      billingCycle: input.billingCycle,
      monthlyPriceNpr: Math.max(0, Math.min(500000, Number(input.monthlyPriceNpr) || 0)),
      status: input.status,
      renewalDate: input.renewalDate.slice(0, 20),
      maxBranches: Math.max(0, Math.min(500, Math.floor(Number(input.maxBranches) || 1))),
      maxStaff: Math.max(0, Math.min(5000, Math.floor(Number(input.maxStaff) || 5))),
      maxRooms: Math.max(0, Math.min(5000, Math.floor(Number(input.maxRooms) || 0))),
      features: {
        hotelPms: Boolean(input.features.hotelPms),
        qrOrdering: Boolean(input.features.qrOrdering),
        accountingIrd: Boolean(input.features.accountingIrd),
        whatsappPromo: Boolean(input.features.whatsappPromo),
        banquetEvents: Boolean(input.features.banquetEvents),
        onlineStorefront: Boolean(input.features.onlineStorefront),
      },
      updatedAt: serverTimestamp(),
    };
    if (input.businessNameNp?.trim()) payload.businessNameNp = input.businessNameNp.trim().slice(0, 100);
    if (input.panVatNo?.trim()) payload.panVatNo = input.panVatNo.trim().slice(0, 32);
    if (input.trialEndsAt?.trim()) payload.trialEndsAt = input.trialEndsAt.trim().slice(0, 20);
    if (input.notes?.trim()) payload.notes = input.notes.trim().slice(0, 400);
    payload.createdAt = existing ? Timestamp.fromDate(existing.createdAt) : serverTimestamp();
    return payload;
  };

  const seedStarterSaasData = useCallback(async () => {
    if (!isBootstrappedOwner) return;
    try {
      for (const t of STARTER_SAAS_TENANTS) {
        await setDoc(doc(db, 'saasTenants', t.id), buildTenantPayload(t, t));
      }
      for (const inv of STARTER_SAAS_INVOICES) {
        const invPayload: Record<string, unknown> = {
          invoiceNo: inv.invoiceNo,
          tenantId: inv.tenantId,
          tenantName: inv.tenantName,
          planId: inv.planId,
          billingCycle: inv.billingCycle,
          periodLabel: inv.periodLabel,
          amountNpr: inv.amountNpr,
          paymentMethod: inv.paymentMethod,
          status: inv.status,
          dueDate: inv.dueDate,
          bsDate: inv.bsDate,
          createdAt: Timestamp.fromDate(inv.createdAt),
        };
        if (inv.paymentRef) invPayload.paymentRef = inv.paymentRef;
        if (inv.paymentProofNote) invPayload.paymentProofNote = inv.paymentProofNote;
        if (inv.paidAt) invPayload.paidAt = inv.paidAt;
        await setDoc(doc(db, 'saasInvoices', inv.id), invPayload);
      }
      notify('Synced 4 SaaS clients & 4 NPR invoices to Firestore');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'saasTenants');
    }
  }, [isBootstrappedOwner, notify]);

  const ensureSeededBeforeMutate = useCallback(async () => {
    if (usingStarterSaas) {
      await seedStarterSaasData();
    }
  }, [usingStarterSaas, seedStarterSaasData]);

  const saveTenant = useCallback(
    async (input: SaveTenantInput) => {
      if (!isBootstrappedOwner) return;
      try {
        await ensureSeededBeforeMutate();
        const id = input.id
          ? sanitizeId(input.id, 'TNT')
          : `TNT_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
        const existing = tenants.find((t) => t.id === id);
        await setDoc(doc(db, 'saasTenants', id), buildTenantPayload(input, existing));
        notify(existing ? `Updated ${input.businessName}` : `Onboarded ${input.businessName}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'saasTenants');
      }
    },
    [isBootstrappedOwner, ensureSeededBeforeMutate, tenants, notify]
  );

  const toggleTenantStatus = useCallback(
    async (tenantId: string, status: SaasTenantStatus) => {
      const target = tenants.find((t) => t.id === tenantId);
      if (!target) return;
      await saveTenant({ ...target, status });
    },
    [tenants, saveTenant]
  );

  const toggleTenantFeature = useCallback(
    async (tenantId: string, feature: keyof SaasFeatureFlags, enabled: boolean) => {
      const target = tenants.find((t) => t.id === tenantId);
      if (!target) return;
      await saveTenant({
        ...target,
        features: { ...target.features, [feature]: enabled },
      });
    },
    [tenants, saveTenant]
  );

  const deleteTenant = useCallback(
    async (tenantId: string) => {
      if (!isBootstrappedOwner) return;
      try {
        await ensureSeededBeforeMutate();
        await deleteDoc(doc(db, 'saasTenants', tenantId));
        if (activeTenantId === tenantId) switchTenant(null);
        notify('Client removed from SaaS registry', 'amber');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `saasTenants/${tenantId}`);
      }
    },
    [isBootstrappedOwner, ensureSeededBeforeMutate, activeTenantId, switchTenant, notify]
  );

  const saveInvoice = useCallback(
    async (input: SaveInvoiceInput) => {
      if (!isBootstrappedOwner) return;
      try {
        await ensureSeededBeforeMutate();
        const id = input.id
          ? sanitizeId(input.id, 'SINV')
          : `SINV_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
        const existing = invoices.find((i) => i.id === id);
        const fyYear = adToBs(new Date()).year;
        const invoiceNo =
          input.invoiceNo?.trim() ||
          existing?.invoiceNo ||
          `SAAS-${fyYear}-${String(invoices.length + 1).padStart(3, '0')}`;
        const payload: Record<string, unknown> = {
          invoiceNo: invoiceNo.slice(0, 40),
          tenantId: input.tenantId.slice(0, 128),
          tenantName: input.tenantName.trim().slice(0, 100),
          planId: input.planId,
          billingCycle: input.billingCycle,
          periodLabel: input.periodLabel.trim().slice(0, 60) || 'Subscription Renewal',
          amountNpr: Math.max(0, Math.min(5000000, Number(input.amountNpr) || 0)),
          paymentMethod: input.paymentMethod,
          status: input.status,
          dueDate: input.dueDate.slice(0, 20),
          bsDate: existing?.bsDate || adToBs(new Date()).iso,
          createdAt: existing ? Timestamp.fromDate(existing.createdAt) : serverTimestamp(),
        };
        if (input.paymentRef?.trim()) payload.paymentRef = input.paymentRef.trim().slice(0, 80);
        if (input.paymentProofNote?.trim())
          payload.paymentProofNote = input.paymentProofNote.trim().slice(0, 240);
        if (input.paidAt?.trim()) payload.paidAt = input.paidAt.trim().slice(0, 32);
        await setDoc(doc(db, 'saasInvoices', id), payload);
        notify(`Saved invoice ${invoiceNo}`);
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'saasInvoices');
      }
    },
    [isBootstrappedOwner, ensureSeededBeforeMutate, invoices, notify]
  );

  const markInvoicePaid = useCallback(
    async (
      invoice: SaasInvoice,
      opts: { paymentMethod: SaasPaymentMethod; paymentRef?: string; paymentProofNote?: string }
    ) => {
      const today = todayIsoAd();
      await saveInvoice({
        ...invoice,
        paymentMethod: opts.paymentMethod,
        paymentRef: opts.paymentRef,
        paymentProofNote: opts.paymentProofNote,
        status: 'paid',
        paidAt: today,
      });
      const tenant = tenants.find((t) => t.id === invoice.tenantId);
      if (tenant) {
        const baseDate = tenant.renewalDate > today ? tenant.renewalDate : today;
        const addDays = invoice.billingCycle === 'annual' ? 365 : 30;
        await saveTenant({
          ...tenant,
          status: 'active',
          renewalDate: addDaysIso(baseDate, addDays),
        });
      }
      notify(`Verified ${invoice.invoiceNo} & extended subscription renewal`);
    },
    [saveInvoice, tenants, saveTenant, notify]
  );

  const deleteInvoice = useCallback(
    async (invoiceId: string) => {
      if (!isBootstrappedOwner) return;
      try {
        await ensureSeededBeforeMutate();
        await deleteDoc(doc(db, 'saasInvoices', invoiceId));
        notify('Invoice removed', 'amber');
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `saasInvoices/${invoiceId}`);
      }
    },
    [isBootstrappedOwner, ensureSeededBeforeMutate, notify]
  );

  const submitTrialRequest = useCallback(
    async (
      input: SubmitTrialRequestInput
    ): Promise<{ ok: boolean; id?: string; error?: string }> => {
      const reqId = sanitizeId(`TRQ_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, 'TRQ');
      const businessName = input.businessName.trim().slice(0, 100);
      const ownerName = input.ownerName.trim().slice(0, 80);
      const phone = input.phone.trim().slice(0, 32);
      const email = input.email.trim().slice(0, 120);
      const city = input.city.trim().slice(0, 60);
      const notes = (input.notes || '').trim().slice(0, 400);

      if (businessName.length < 2 || ownerName.length < 2 || phone.length < 6 || email.length < 3 || city.length < 2) {
        return { ok: false, error: 'Please complete all required business and contact fields.' };
      }

      try {
        await setDoc(doc(db, 'saasTrialRequests', reqId), {
          businessName,
          ownerName,
          phone,
          email,
          city,
          propertyType: input.propertyType,
          planId: input.planId,
          billingCycle: input.billingCycle,
          ...(notes ? { notes } : {}),
          status: 'pending',
          createdAt: serverTimestamp(),
        });
        notify('Trial request submitted! Our team will activate your workspace shortly.');
        return { ok: true, id: reqId };
      } catch (err) {
        try {
          handleFirestoreError(err, OperationType.CREATE, `saasTrialRequests/${reqId}`);
        } catch {
          // Swallow so public visitor sees friendly message
        }
        return { ok: false, error: 'Could not submit request right now. Please try again.' };
      }
    },
    [notify]
  );

  const approveTrialRequest = useCallback(
    async (req: SaasTrialRequest) => {
      if (!isBootstrappedOwner) return;
      const plan = SAAS_PLANS.find((p) => p.id === req.planId) || SAAS_PLANS[1];
      const tenantId = sanitizeId(`${slugify(req.businessName)}-${Date.now().toString(36).slice(-4)}`, 'TEN');
      const today = todayIsoAd();
      const trialEnd = addDaysIso(today, 14);
      await saveTenant({
        id: tenantId,
        businessName: req.businessName,
        ownerName: req.ownerName,
        ownerEmail: req.email,
        phone: req.phone,
        city: req.city,
        propertyType: req.propertyType,
        planId: plan.id,
        billingCycle: req.billingCycle,
        monthlyPriceNpr: plan.monthlyPriceNpr,
        status: 'trial',
        trialEndsAt: trialEnd,
        renewalDate: trialEnd,
        maxBranches: plan.maxBranches,
        maxStaff: plan.maxStaff,
        maxRooms: req.propertyType === 'restaurant' ? 0 : plan.maxRooms,
        features: { ...plan.features },
        notes: req.notes || 'Created from public 14-day trial request.',
      });
      try {
        await updateDoc(doc(db, 'saasTrialRequests', req.id), {
          status: 'approved',
          convertedTenantId: tenantId,
        });
        notify(`Approved ${req.businessName} — 14-day trial tenant created`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `saasTrialRequests/${req.id}`);
      }
    },
    [isBootstrappedOwner, saveTenant, notify]
  );

  const dismissTrialRequest = useCallback(
    async (req: SaasTrialRequest) => {
      if (!isBootstrappedOwner) return;
      try {
        await updateDoc(doc(db, 'saasTrialRequests', req.id), {
          status: 'dismissed',
        });
        notify(`Dismissed trial request from ${req.businessName}`, 'amber');
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `saasTrialRequests/${req.id}`);
      }
    },
    [isBootstrappedOwner, notify]
  );

  const isFeatureEnabled = useCallback(
    (feature: keyof SaasFeatureFlags) => {
      if (feature === 'onlineStorefront') return true;
      if (!activeTenant) return true;
      return Boolean(activeTenant.features[feature]);
    },
    [activeTenant]
  );

  const value: SaasContextValue = {
    tenants,
    invoices,
    trialRequests: cloudTrialRequests,
    usingStarterSaas,
    loadingSaas: isBootstrappedOwner && (!loadedTenants || !loadedInvoices),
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
    submitTrialRequest,
    approveTrialRequest,
    dismissTrialRequest,
    seedStarterSaasData,
    isFeatureEnabled,
  };

  return <SaasContext.Provider value={value}>{children}</SaasContext.Provider>;
}

export function useSaas() {
  const ctx = useContext(SaasContext);
  if (!ctx) throw new Error('useSaas must be used inside SaasProvider');
  return ctx;
}
