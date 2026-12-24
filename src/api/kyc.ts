import { apiFetch, getApiToken, isApiEnabled } from './client';

export interface ServerKycRecord {
  id: string;
  branchId: string;
  reservationId?: string | null;
  guestName: string;
  documentType: 'citizenship' | 'passport' | 'voter_id' | 'driving_license';
  documentNumber: string;
  nationality: string;
  address: string;
  phone: string;
  createdAt: string;
  expiresAt: string;
}

export interface ServerKycAuditEntry {
  id: number;
  actorId: string | null;
  action: string;
  recordId: string | null;
  reason: string | null;
  createdAt: string;
}

export function isServerKycEnabled(): boolean {
  return isApiEnabled() && Boolean(getApiToken());
}

export async function apiListKyc(reason = 'Front desk KYC register'): Promise<ServerKycRecord[]> {
  const res = await apiFetch<{ records: ServerKycRecord[] }>(
    `/kyc?reason=${encodeURIComponent(reason)}`
  );
  return res.records;
}

export async function apiCreateKyc(
  record: Omit<ServerKycRecord, 'createdAt' | 'expiresAt' | 'branchId'> & {
    branchId?: string;
    reason?: string;
  }
): Promise<{ id: string; expiresAt: string }> {
  return apiFetch('/kyc', { method: 'POST', body: JSON.stringify(record) });
}

export async function apiDeleteKyc(id: string): Promise<void> {
  await apiFetch(`/kyc/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function apiListKycAudit(): Promise<ServerKycAuditEntry[]> {
  const res = await apiFetch<{ logs: ServerKycAuditEntry[] }>('/kyc/audit');
  return res.logs;
}

export async function apiPurgeExpiredKyc(): Promise<{ purged: number; retentionYears: number }> {
  return apiFetch('/kyc/purge-expired', { method: 'POST' });
}
