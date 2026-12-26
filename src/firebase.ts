/**
 * Offline-first data & auth entry point.
 * All operations are served from browser localStorage via ./localDb — no cloud
 * database or external authentication service is required.
 */

import {
  apiLogin,
  apiLogout,
  apiMe,
  detectApi,
  getApiToken,
  isApiEnabled,
  onServerAuthChange,
  toClientUser,
} from './api/client';
import { Timestamp } from './localDb';

export {
  Timestamp,
  collection,
  db,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  initializeApp,
  getApps,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  auth,
  googleProvider,
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  STAFF_AUTH_DOMAIN,
  exportDatabaseJson,
  importDatabaseJson,
  downloadDatabaseBackup,
  type User,
  type DocumentReference,
  type CollectionReference,
  type Query,
  type DocumentSnapshot,
  type QuerySnapshot,
  type WriteBatch,
} from './localDb';
import {
  auth,
  createUserWithEmailAndPassword,
  isOwnerSetupRequired as localIsOwnerSetupRequired,
  normalizeEmail,
  onAuthStateChanged as onLocalAuthStateChanged,
  setupOwnerPassword as localSetupOwnerPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  STAFF_AUTH_DOMAIN,
  type User,
} from './localDb';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
  console.error('Local DB Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

/** True when the owner password has not been set in local-only mode. */
export function isOwnerSetupRequired(): boolean {
  return isApiEnabled() ? false : localIsOwnerSetupRequired();
}

export async function setupOwnerPassword(password: string): Promise<void> {
  if (isApiEnabled()) {
    throw new Error('Owner password is managed by the server. Set OWNER_PASSWORD in server/.env.');
  }
  return localSetupOwnerPassword(password);
}

export function onAuthStateChanged(_auth: unknown, cb: (user: User | null) => void): () => void {
  let localUser: User | null = null;
  let serverUser: User | null = null;
  let disposed = false;
  let restoreInFlight = false;

  const emit = () => cb(isApiEnabled() && getApiToken() ? serverUser : (localUser ?? serverUser));

  const unsubLocal = onLocalAuthStateChanged(null, (u) => {
    localUser = u;
    emit();
  });
  const unsubServer = onServerAuthChange((u) => {
    serverUser = u;
    emit();
  });

  // Probe API availability and restore any server session. The first probe can
  // race server startup, so retry until the API answers (or we are unsubscribed).
  const restoreSession = async () => {
    if (restoreInFlight || disposed) return;
    restoreInFlight = true;
    try {
      const ok = await detectApi();
      if (disposed) return;
      if (ok && getApiToken() && !serverUser) {
        const u = await apiMe();
        if (disposed) return;
        serverUser = u ? toClientUser(u) : null;
      }
      emit();
    } finally {
      restoreInFlight = false;
    }
  };
  void restoreSession();
  const interval = setInterval(() => {
    void restoreSession();
  }, 3000);

  return () => {
    disposed = true;
    clearInterval(interval);
    unsubLocal();
    unsubServer();
  };
}

export async function testConnection(): Promise<boolean> {
  await detectApi();
  return true;
}

export function cleanUsernameInput(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');
}

export function normalizeStaffIdentifier(input: string): string {
  return normalizeEmail(input);
}

export function usernameFromEmail(email?: string | null): string {
  if (!email) return '';
  const lower = email.toLowerCase();
  const suffix = `@${STAFF_AUTH_DOMAIN}`;
  if (lower.endsWith(suffix)) {
    return lower.slice(0, -suffix.length);
  }
  return email;
}

export async function signInWithUsernamePassword(usernameOrEmail: string, password: string) {
  // Re-probe: the first /health check can race the dev/prod server startup.
  if (!isApiEnabled()) await detectApi();
  if (isApiEnabled()) {
    const res = await apiLogin(usernameOrEmail.trim(), password);
    return { user: toClientUser(res.user) };
  }
  return signInWithEmailAndPassword(usernameOrEmail, password);
}

export async function createStaffAuthAccount(
  usernameOrEmail: string,
  password: string
): Promise<{ uid: string; email: string; username: string }> {
  const cred = await createUserWithEmailAndPassword(usernameOrEmail, password);
  const email = cred.user.email || '';
  return {
    uid: cred.user.uid,
    email,
    username: usernameFromEmail(email),
  };
}

export async function signInWithGoogle() {
  return signInWithPopup();
}

export async function signOutUser() {
  if (getApiToken()) await apiLogout();
  return signOut();
}

export function toDateValue(raw: unknown): Date {
  if (raw instanceof Timestamp) return raw.toDate();
  if (raw instanceof Date) return raw;
  if (typeof raw === 'string' || typeof raw === 'number') {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function sanitizeId(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_')
    .slice(0, 24);
}
