/**
 * Client for the Greenleaf API (Phase 1 pilot).
 * When the API is reachable the app uses server auth and mirrors server orders
 * into the local store for POS / KDS / order tracking. When the API is down,
 * the app keeps working fully offline via localDb.
 */

import { db, doc, setDoc, type User } from '../localDb';

const configuredApiBase = import.meta.env.VITE_API_URL as string | undefined;

// In local dev the API runs on :4000 next to the Vite server; in production the
// API is served from the same origin as the built frontend.
const isLocalDevHost =
  typeof window !== 'undefined' &&
  ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
  window.location.port !== '' &&
  window.location.port !== '4000' &&
  window.location.port !== '80' &&
  window.location.port !== '443';

const API_BASE = configuredApiBase || (isLocalDevHost ? 'http://localhost:4000' : '');
const TOKEN_KEY = 'greenleaf_api_token';

export interface ServerUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: 'admin' | 'manager' | 'cashier' | 'kitchen' | 'front_desk';
}

export interface ServerOrder {
  id: string;
  branchId: string;
  fiscalYear: string;
  orderNumber: number;
  status: string;
  source: string;
  fulfillment: string;
  tableNumber: number | null;
  customerName: string | null;
  customerPhone: string | null;
  notes: string | null;
  subtotal: string;
  discount: string;
  tax: string;
  total: string;
  paymentStatus: string;
  detail?: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServerChangeEvent {
  type: 'order.created' | 'order.paid';
  at: string;
  payload: Record<string, unknown>;
}

let apiEnabled = false;
const authListeners = new Set<(user: User | null) => void>();

export function isApiEnabled(): boolean {
  return apiEnabled;
}

export function getApiToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setApiToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}

export async function detectApi(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
    clearTimeout(timer);
    apiEnabled = res.ok;
    return apiEnabled;
  } catch {
    apiEnabled = false;
    return false;
  }
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getApiToken();
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    const err = new Error(body.message || body.error || `API error ${res.status}`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = body.error;
    err.status = res.status;
    throw err;
  }
  return res.json() as Promise<T>;
}

export function toClientUser(u: ServerUser): User {
  return {
    uid: u.id,
    email: u.email,
    emailVerified: true,
    displayName: u.displayName,
    isAnonymous: false,
    tenantId: null,
    providerData: [{ providerId: 'server', email: u.email }],
  };
}

/** Mirrors the server's RBAC decision so existing UI role checks work unchanged. */
async function mirrorStaffRole(u: ServerUser): Promise<void> {
  await setDoc(doc(db, 'staff', u.id), {
    username: u.username,
    email: u.email,
    displayName: u.displayName,
    role: u.role,
    active: true,
  });
  if (u.role === 'admin') {
    await setDoc(doc(db, 'admins', u.id), { active: true });
  }
}

export function onServerAuthChange(cb: (user: User | null) => void): () => void {
  authListeners.add(cb);
  return () => authListeners.delete(cb);
}

function emitServerAuth(user: User | null): void {
  for (const cb of authListeners) cb(user);
}

export async function apiLogin(
  username: string,
  password: string
): Promise<{ token: string; user: ServerUser }> {
  const res = await apiFetch<{ token: string; user: ServerUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  setApiToken(res.token);
  await mirrorStaffRole(res.user);
  emitServerAuth(toClientUser(res.user));
  return res;
}

export async function apiMe(): Promise<ServerUser | null> {
  const token = getApiToken();
  if (!token) return null;
  try {
    const res = await apiFetch<{ user: ServerUser }>('/auth/me');
    await mirrorStaffRole(res.user);
    return res.user;
  } catch {
    setApiToken(null);
    return null;
  }
}

export async function apiLogout(): Promise<void> {
  const token = getApiToken();
  if (token) {
    await apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
  }
  setApiToken(null);
  emitServerAuth(null);
}

export async function apiCreateOrder(payload: {
  items: Array<{ name: string; qty: number; unitPrice: number; menuId?: string }>;
  source?: string;
  fulfillment?: string;
  tableNumber?: number;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
}): Promise<ServerOrder> {
  const res = await apiFetch<{ order: ServerOrder }>('/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  await syncServerOrders();
  return res.order;
}

export async function apiPayOrder(
  orderId: string,
  payload: {
    payments: Array<{ method: string; amount: number; reference?: string }>;
    discount?: number;
    taxRate?: number;
    clientOpId?: string;
  }
): Promise<{ invoice: Record<string, unknown>; replayed: boolean }> {
  const res = await apiFetch<{ invoice: Record<string, unknown>; replayed: boolean }>(
    `/orders/${encodeURIComponent(orderId)}/pay`,
    { method: 'POST', body: JSON.stringify(payload) }
  );
  await syncServerOrders();
  return res;
}

/** Submits a full POS order to the server, which allocates its order and fiscal numbers. */
export async function apiSubmitOrder(payload: Record<string, unknown>): Promise<{
  order: ServerOrder;
  fiscalInvoiceNo: string | null;
  replayed: boolean;
}> {
  const res = await apiFetch<{
    order: ServerOrder;
    fiscalInvoiceNo: string | null;
    replayed: boolean;
  }>('/orders/submit', { method: 'POST', body: JSON.stringify(payload) });
  await syncServerOrders();
  return res;
}

/** Mirrors server orders into the local store so POS, KDS and tracking see them. */
export async function syncServerOrders(): Promise<number> {
  if (!apiEnabled || !getApiToken()) return 0;
  const { orders } = await apiFetch<{ orders: ServerOrder[] }>('/orders?limit=150');
  for (const o of orders) {
    const detail = o.detail || {};
    await setDoc(doc(db, 'orders', o.id), {
      orderNumber: o.orderNumber,
      source: o.source,
      fulfillment: o.fulfillment,
      deliveryChannel: detail.deliveryChannel || 'direct',
      tableNumber: o.tableNumber ?? undefined,
      customerId: detail.customerId ? String(detail.customerId) : undefined,
      customerName: o.customerName ?? undefined,
      customerPhone: o.customerPhone ?? undefined,
      customerPan: detail.customerPan ? String(detail.customerPan) : undefined,
      deliveryAddress: detail.deliveryAddress ? String(detail.deliveryAddress) : undefined,
      items: Array.isArray(detail.items) ? detail.items : [],
      notes: o.notes ?? undefined,
      couponCode: detail.couponCode ? String(detail.couponCode) : undefined,
      subtotal: Number(o.subtotal),
      discount: Number(o.discount),
      serviceCharge: Number(detail.serviceCharge ?? 0),
      taxableAmount: detail.taxableAmount !== undefined ? Number(detail.taxableAmount) : undefined,
      exemptAmount: detail.exemptAmount !== undefined ? Number(detail.exemptAmount) : undefined,
      tax: Number(o.tax),
      tip: Number(detail.tip ?? 0),
      total: Number(o.total),
      cashPaid: Number(detail.cashPaid ?? 0),
      cardPaid: Number(detail.cardPaid ?? 0),
      digitalPaid: Number(detail.digitalPaid ?? 0),
      invoiceType: detail.invoiceType,
      fiscalYear: o.fiscalYear,
      bsDate: detail.bsDate,
      locked: Boolean(detail.locked ?? o.paymentStatus === 'paid'),
      printCount: Number(detail.printCount ?? 0),
      cbmsStatus: detail.cbmsStatus || 'local_ready',
      status: o.status,
      paymentMethod: detail.paymentMethod,
      paymentStatus: o.paymentStatus,
      branchId: o.branchId,
      // Attached to the mirrored order so receipts and Sales views show the server invoice.
      ...(detail.fiscalInvoiceNo ? { fiscalInvoiceNo: String(detail.fiscalInvoiceNo) } : {}),
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    });
    await setDoc(doc(db, 'orderStatus', o.id), {
      orderNumber: o.orderNumber,
      source: o.source,
      fulfillment: o.fulfillment,
      tableNumber: o.tableNumber ?? undefined,
      total: Number(o.total),
      status: o.status,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    });
  }
  return orders.length;
}

export interface ServerOverview {
  orders: { totalOrders: number; paidOrders: number; revenue: string };
  invoices: number;
  cbms: { synced: number; pending: number };
  kyc: number;
  generatedAt: string;
}

export interface ServerCbmsJob {
  id: number;
  invoiceId: string;
  status: 'local_ready' | 'pending' | 'synced' | 'failed';
  attempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  payload: Record<string, unknown>;
}

export async function apiGetOverview(): Promise<ServerOverview> {
  return apiFetch<ServerOverview>('/overview');
}

export async function apiGetCbmsJobs(): Promise<{ jobs: ServerCbmsJob[]; transport: string }> {
  return apiFetch<{ jobs: ServerCbmsJob[]; transport: string }>('/cbms/jobs');
}

export async function apiProcessCbms(): Promise<{
  reopened: number;
  processed: number;
  synced: number;
  failed: number;
  transport: string;
}> {
  return apiFetch('/cbms/process', { method: 'POST' });
}

/** Subscribe to the server change feed (SSE); returns an unsubscribe function. */
export function subscribeServerChanges(onChange: (event: ServerChangeEvent) => void): () => void {
  const token = getApiToken();
  if (!apiEnabled || !token) return () => undefined;

  const source = new EventSource(`${API_BASE}/events?token=${encodeURIComponent(token)}`);
  const handler = (e: MessageEvent) => {
    try {
      const event = JSON.parse(e.data) as ServerChangeEvent;
      onChange(event);
      void syncServerOrders().catch(() => undefined);
    } catch {
      // ignore malformed events
    }
  };
  source.addEventListener('change', handler as EventListener);
  return () => {
    source.removeEventListener('change', handler as EventListener);
    source.close();
  };
}
