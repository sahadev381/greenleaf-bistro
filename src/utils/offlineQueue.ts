export interface OfflineOrderPayload {
  id: string;
  queuedAt: string;
  payload: Record<string, unknown>;
  alertPayload: Record<string, unknown>;
}

const STORAGE_KEY = 'greenleaf_offline_orders_v1';

export function loadOfflineQueue(): OfflineOrderPayload[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function enqueueOfflineOrder(item: OfflineOrderPayload): OfflineOrderPayload[] {
  const next = [...loadOfflineQueue(), item];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors gracefully
  }
  return next;
}

export function removeOfflineOrder(id: string): OfflineOrderPayload[] {
  const next = loadOfflineQueue().filter((x) => x.id !== id);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearOfflineQueue(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
