/**
 * Offline-first data & auth entry point.
 * All operations are served from browser localStorage via ./localDb — no cloud
 * database or external authentication service is required.
 */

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
  onAuthStateChanged,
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
  isOwnerSetupRequired,
  setupOwnerPassword,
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
  normalizeEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  STAFF_AUTH_DOMAIN,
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

export async function testConnection(): Promise<boolean> {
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
