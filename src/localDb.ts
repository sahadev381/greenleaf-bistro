/**
 * Offline local database & auth layer.
 * Implements the small subset of the Firestore / Firebase Auth API used by the app,
 * backed entirely by browser localStorage so no cloud database is required.
 */

import { ADMIN_EMAIL, DEFAULT_FRONTPAGE, DEFAULT_SETTINGS } from './types';
import {
  STARTER_COUPONS,
  STARTER_CUSTOMERS,
  STARTER_EXPENSES,
  STARTER_INVENTORY,
  STARTER_MENU,
  STARTER_MODIFIERS,
  STARTER_ORDERS,
  STARTER_PURCHASES,
  STARTER_RECIPES,
  STARTER_RESERVATIONS,
  STARTER_SUPPLIERS,
  STARTER_TABLES,
} from './data/starterWorkbook';
import {
  DEFAULT_FX_RATES,
  STARTER_BANQUET_BOOKINGS,
  STARTER_FOLIO_ITEMS,
  STARTER_GUEST_KYC,
  STARTER_HOTEL_ROOMS,
  STARTER_RESERVATIONS as STARTER_HOTEL_RESERVATIONS,
  STARTER_ROOM_TYPES,
} from './data/starterHotel';

const DB_KEY = 'greenleaf_local_db_v2';
const AUTH_KEY = 'greenleaf_local_auth_v1';
const SESSION_KEY = 'greenleaf_local_session_v1';
export const STAFF_AUTH_DOMAIN = 'staff.greenleaf.app';

// Mirrors Firestore's DocumentData index signature so existing typed consumers compile unchanged.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DataMap = Record<string, any>;
type Store = Record<string, Record<string, DataMap>>;

const SERVER_TIMESTAMP = '__greenleaf_server_timestamp__';

export class Timestamp {
  private readonly date: Date;
  constructor(seconds: number, nanoseconds = 0) {
    this.date = new Date(seconds * 1000 + Math.floor(nanoseconds / 1e6));
  }
  static fromDate(d: Date): Timestamp {
    return new Timestamp(Math.floor(d.getTime() / 1000), (d.getTime() % 1000) * 1e6);
  }
  static now(): Timestamp {
    return Timestamp.fromDate(new Date());
  }
  toDate(): Date {
    return new Date(this.date.getTime());
  }
  toMillis(): number {
    return this.date.getTime();
  }
}

export function serverTimestamp(): { __sentinel: typeof SERVER_TIMESTAMP } {
  return { __sentinel: SERVER_TIMESTAMP };
}

function safeRead(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Returns false when storage is unavailable (private mode) or full. */
function safeWrite(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function toPlainValue(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (value instanceof Timestamp || value instanceof Date) {
    return (value instanceof Timestamp ? value.toDate() : value).toISOString();
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (obj.__sentinel === SERVER_TIMESTAMP) return new Date().toISOString();
    if (Array.isArray(value)) return value.map(toPlainValue);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) out[k] = toPlainValue(v);
    return out;
  }
  return value;
}

function toPlainDoc(data: DataMap): DataMap {
  return toPlainValue(data) as DataMap;
}

let storeCorrupted = false;

function loadStore(): Store {
  const raw = safeRead(DB_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Store) : {};
  } catch {
    // Keep the corrupt payload for manual recovery instead of silently wiping it.
    storeCorrupted = true;
    safeWrite(`${DB_KEY}_corrupt`, raw);
    return {};
  }
}

let store: Store = loadStore();

/** Returns false when the write could not be persisted (quota / private mode). */
function persist(): boolean {
  return safeWrite(DB_KEY, JSON.stringify(store));
}

// ---------- Starter seed (first run only) ----------

function seedCollection(name: string, rows: Array<{ id: string }>): void {
  store[name] = store[name] || {};
  for (const row of rows) {
    const { id, ...rest } = row as unknown as Record<string, unknown>;
    const docId = String(id || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '_');
    if (!docId) continue;
    store[name][docId] = toPlainDoc({ ...rest, updatedAt: serverTimestamp() });
  }
}

const OWNER_UID = 'LOCAL_OWNER';

function ensureSeeded(): void {
  if (safeRead(DB_KEY)) return;

  seedCollection('menu', STARTER_MENU);
  seedCollection('modifiers', STARTER_MODIFIERS);
  seedCollection('recipes', STARTER_RECIPES);
  seedCollection('tables', STARTER_TABLES);
  seedCollection('inventory', STARTER_INVENTORY);
  seedCollection('coupons', STARTER_COUPONS);
  seedCollection('expenses', STARTER_EXPENSES);
  seedCollection('suppliers', STARTER_SUPPLIERS);
  seedCollection('customers', STARTER_CUSTOMERS);
  seedCollection('purchases', STARTER_PURCHASES);
  seedCollection('reservations', STARTER_RESERVATIONS);
  seedCollection('orders', STARTER_ORDERS);

  // Hotel module starter data
  seedCollection('roomTypes', STARTER_ROOM_TYPES);
  seedCollection('rooms', STARTER_HOTEL_ROOMS);
  seedCollection('hotelReservations', STARTER_HOTEL_RESERVATIONS);
  seedCollection('guestKyc', STARTER_GUEST_KYC);
  seedCollection('guestFolioItems', STARTER_FOLIO_ITEMS);
  seedCollection('banquetBookings', STARTER_BANQUET_BOOKINGS);
  for (const fx of DEFAULT_FX_RATES) {
    store.fxRates = store.fxRates || {};
    store.fxRates[fx.code] = toPlainDoc({ ...fx, updatedAt: serverTimestamp() });
  }
  // Public room showcase mirrors the starter room types and availability.
  for (const rt of STARTER_ROOM_TYPES) {
    const ofType = STARTER_HOTEL_ROOMS.filter((r) => r.roomTypeId === rt.id);
    const availableNow = ofType.filter(
      (r) => r.status !== 'occupied' && r.status !== 'ooo' && r.status !== 'oos'
    ).length;
    store.publicRooms = store.publicRooms || {};
    store.publicRooms[rt.id] = toPlainDoc({
      code: rt.code,
      name: rt.name,
      ...(rt.nameNp ? { nameNp: rt.nameNp } : {}),
      baseRateNpr: rt.baseRateNpr,
      extraBedRate: rt.extraBedRate,
      maxAdults: rt.maxAdults,
      maxChildren: rt.maxChildren,
      cpAddon: rt.cpAddon,
      mapAddon: rt.mapAddon,
      apAddon: rt.apAddon,
      amenities: rt.amenities,
      totalUnits: ofType.length,
      availableNow,
      updatedAt: serverTimestamp(),
    });
  }

  store.settings = {
    bistro: toPlainDoc({ ...DEFAULT_SETTINGS, updatedAt: serverTimestamp() }),
    frontpage: toPlainDoc({ ...DEFAULT_FRONTPAGE, updatedAt: serverTimestamp() }),
  };
  store.meta = {
    workbook: toPlainDoc({
      initialized: true,
      workbookName: 'Greenleaf Bistro Org Workbook (Offline)',
      updatedAt: serverTimestamp(),
    }),
  };
  store.staff = {
    [OWNER_UID]: toPlainDoc({
      username: 'admin',
      email: ADMIN_EMAIL,
      displayName: 'Organization Owner',
      role: 'admin',
      active: true,
      createdAt: serverTimestamp(),
    }),
  };
  store.admins = {
    [OWNER_UID]: toPlainDoc({ active: true, createdAt: serverTimestamp() }),
  };
  persist();
}

ensureSeeded();

// ---------- Reference & Snapshot types ----------

export interface DocumentReference {
  readonly kind: 'doc';
  readonly path: string;
  readonly collectionPath: string;
  readonly id: string;
  readonly parent: CollectionReference;
}

export interface CollectionReference {
  readonly kind: 'collection';
  readonly path: string;
  readonly id: string;
}

export interface QueryConstraint {
  type: 'orderBy' | 'limit';
  field?: string;
  direction?: 'asc' | 'desc';
  count?: number;
}

export interface Query {
  readonly kind: 'query';
  readonly ref: CollectionReference;
  readonly constraints: QueryConstraint[];
}

export interface DocumentSnapshot {
  readonly id: string;
  readonly ref: DocumentReference;
  exists(): boolean;
  data(): DataMap;
  get(field: string): unknown;
}

export interface QuerySnapshot {
  readonly docs: DocumentSnapshot[];
  readonly size: number;
  readonly empty: boolean;
  forEach(cb: (doc: DocumentSnapshot) => void): void;
}

export interface WriteBatch {
  set(ref: DocumentReference, data: DataMap, options?: { merge?: boolean }): WriteBatch;
  update(ref: DocumentReference, data: DataMap): WriteBatch;
  delete(ref: DocumentReference): WriteBatch;
  commit(): Promise<void>;
}

export function getFirestore(): Store {
  return store;
}

export const db = getFirestore();

export function initializeApp(): { name: string } {
  return { name: 'local' };
}

export function getApps(): Array<{ name: string }> {
  return [{ name: 'local' }];
}

export function collection(_database: unknown, path: string): CollectionReference {
  const clean = path.replace(/^\/+|\/+$/g, '');
  return { kind: 'collection', path: clean, id: clean.split('/').pop() || clean };
}

export function doc(
  _database: unknown,
  first: string | CollectionReference,
  ...segments: string[]
): DocumentReference {
  const path =
    typeof first === 'object'
      ? [first.path, ...segments].join('/')
      : [first, ...segments].join('/');
  const clean = path.replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/');
  const id = parts.pop() || '';
  const collectionPath = parts.join('/');
  if (!collectionPath || !id) {
    throw new Error(`Invalid document reference: "${clean}" (expected a collection/id path)`);
  }
  return {
    kind: 'doc',
    path: clean,
    collectionPath,
    id,
    parent: { kind: 'collection', path: collectionPath, id: parts[parts.length - 1] || collectionPath },
  };
}

export function orderBy(field: string, direction: 'asc' | 'desc' = 'asc'): QueryConstraint {
  return { type: 'orderBy', field, direction };
}

export function limit(count: number): QueryConstraint {
  return { type: 'limit', count };
}

export function query(ref: CollectionReference, ...constraints: QueryConstraint[]): Query {
  return { kind: 'query', ref, constraints };
}

function makeDocSnapshot(ref: DocumentReference, data?: DataMap): DocumentSnapshot {
  return {
    id: ref.id,
    ref,
    exists: () => data !== undefined,
    data: () => (data ? { ...data } : {}),
    get: (field: string) => data?.[field],
  };
}

function readDoc(ref: DocumentReference): DataMap | undefined {
  return store[ref.collectionPath]?.[ref.id];
}

const collator = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
  if (typeof a === 'string' && typeof b === 'string') return collator.compare(a, b);
  return collator.compare(String(a), String(b));
}

function readQuery(q: Query): QuerySnapshot {
  let entries = Object.entries(store[q.ref.path] || {});

  for (const c of q.constraints) {
    if (c.type === 'orderBy' && c.field) {
      const field = c.field;
      const dir = c.direction === 'desc' ? -1 : 1;
      entries = [...entries].sort(([, a], [, b]) => {
        const av = a[field];
        const bv = b[field];
        const aNull = av === undefined || av === null;
        const bNull = bv === undefined || bv === null;
        // Missing values always sort last, regardless of direction.
        if (aNull || bNull) return aNull && bNull ? 0 : aNull ? 1 : -1;
        return compareValues(av, bv) * dir;
      });
    }
    if (c.type === 'limit' && typeof c.count === 'number') {
      entries = entries.slice(0, Math.max(0, c.count));
    }
  }

  const docs = entries.map(([id, data]) => makeDocSnapshot(doc(null, q.ref.path, id), data));
  return {
    docs,
    size: docs.length,
    empty: docs.length === 0,
    forEach: (cb) => docs.forEach(cb),
  };
}

// ---------- Snapshot subscriptions ----------

type Listener =
  | {
      kind: 'doc';
      target: DocumentReference;
      cb: (snap: DocumentSnapshot) => void;
      onError?: (error: Error) => void;
    }
  | {
      kind: 'query';
      target: Query;
      cb: (snap: QuerySnapshot) => void;
      onError?: (error: Error) => void;
    };

const listeners = new Set<Listener>();

function emit(listener: Listener): void {
  if (listener.kind === 'doc') {
    listener.cb(makeDocSnapshot(listener.target, readDoc(listener.target)));
  } else {
    listener.cb(readQuery(listener.target));
  }
}

function notifyListeners(changedCollection: string): void {
  for (const listener of listeners) {
    const path =
      listener.kind === 'doc' ? listener.target.collectionPath : listener.target.ref.path;
    if (path === changedCollection) emit(listener);
  }
}

function subscribe(
  target: DocumentReference | Query,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  next: (snap: any) => void,
  onError?: (error: Error) => void
): () => void {
  const listener: Listener =
    target.kind === 'doc'
      ? { kind: 'doc', target, cb: next, onError }
      : { kind: 'query', target, cb: next, onError };

  listeners.add(listener);

  if (storeCorrupted) {
    onError?.(
      new Error(
        'Local database is corrupted and was reset. A copy of the corrupt data is kept in localStorage for recovery.'
      )
    );
  }

  // Emit initial snapshot, matching Firestore's onSnapshot behaviour.
  emit(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function onSnapshot(
  target: DocumentReference,
  next: (snap: DocumentSnapshot) => void,
  onError?: (error: Error) => void
): () => void;
export function onSnapshot(
  target: Query,
  next: (snap: QuerySnapshot) => void,
  onError?: (error: Error) => void
): () => void;
export function onSnapshot(
  target: DocumentReference | Query,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  next: (snap: any) => void,
  onError?: (error: Error) => void
): () => void {
  return subscribe(target, next, onError);
}

// ---------- Reads & writes ----------

export async function getDoc(ref: DocumentReference): Promise<DocumentSnapshot> {
  return makeDocSnapshot(ref, readDoc(ref));
}

export async function getDocFromServer(ref: DocumentReference): Promise<DocumentSnapshot> {
  return getDoc(ref);
}

type PendingOp =
  | { type: 'set'; ref: DocumentReference; data: DataMap; merge?: boolean }
  | { type: 'update'; ref: DocumentReference; data: DataMap }
  | { type: 'delete'; ref: DocumentReference };

function applyOp(op: PendingOp, touched: Set<string>): void {
  const coll = op.ref.collectionPath;
  if (!store[coll]) store[coll] = {};
  if (op.type === 'set') {
    const plain = toPlainDoc(op.data);
    store[coll][op.ref.id] = op.merge
      ? { ...(store[coll][op.ref.id] || {}), ...plain }
      : plain;
  } else if (op.type === 'update') {
    const existing = store[coll][op.ref.id];
    if (!existing) {
      const err = new Error(`No document to update: ${op.ref.path}`) as Error & { code: string };
      err.code = 'not-found';
      throw err;
    }
    store[coll][op.ref.id] = {
      ...existing,
      ...toPlainDoc(op.data),
    };
  } else {
    delete store[coll][op.ref.id];
  }
  touched.add(coll);
}

function commitOps(ops: PendingOp[]): Promise<void> {
  const touched = new Set<string>();
  const backups = new Map<string, Record<string, DataMap> | undefined>();

  const revert = () => {
    for (const [coll, prev] of backups) {
      if (prev === undefined) delete store[coll];
      else store[coll] = prev;
    }
  };

  try {
    for (const op of ops) {
      const coll = op.ref.collectionPath;
      if (!backups.has(coll)) {
        backups.set(coll, store[coll] ? { ...store[coll] } : undefined);
      }
      applyOp(op, touched);
    }
  } catch (err) {
    revert();
    throw err;
  }

  if (!persist()) {
    revert();
    const message =
      'Local storage is full or unavailable, so the change was not saved. Export a backup and clear old data, then retry.';
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('greenleaf:storage-error', { detail: message }));
    }
    const err = new Error(message) as Error & { code: string };
    err.code = 'storage/full';
    throw err;
  }

  for (const coll of touched) notifyListeners(coll);
  return Promise.resolve();
}

export async function setDoc(
  ref: DocumentReference,
  data: DataMap,
  options?: { merge?: boolean }
): Promise<void> {
  await commitOps([{ type: 'set', ref, data, merge: options?.merge }]);
}

export async function updateDoc(ref: DocumentReference, data: DataMap): Promise<void> {
  await commitOps([{ type: 'update', ref, data }]);
}

export async function deleteDoc(ref: DocumentReference): Promise<void> {
  await commitOps([{ type: 'delete', ref }]);
}

/** Full database export (every collection, including orders, khata, KYC and settings). */
export function exportDatabaseJson(): string {
  return JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), data: store }, null, 2);
}

/** Restore from a JSON export. Replaces the whole store; returns collection count. */
export function importDatabaseJson(json: string): number {
  const parsed = JSON.parse(json) as { version?: number; data?: Store };
  const data = parsed && typeof parsed === 'object' ? parsed.data : undefined;
  if (!data || typeof data !== 'object') {
    throw new Error('Invalid backup file: expected a Greenleaf JSON export.');
  }
  const previous = store;
  store = data;
  if (!persist()) {
    store = previous;
    throw new Error('Could not restore: local storage is full or unavailable.');
  }
  for (const coll of Object.keys(store)) notifyListeners(coll);
  return Object.keys(store).length;
}

/** Download the full database as a JSON file. */
export function downloadDatabaseBackup(fileName = `greenleaf-backup-${new Date().toISOString().slice(0, 10)}.json`): void {
  const blob = new Blob([exportDatabaseJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function writeBatch(_database: unknown): WriteBatch {
  const ops: PendingOp[] = [];
  return {
    set(ref, data, options) {
      ops.push({ type: 'set', ref, data, merge: options?.merge });
      return this;
    },
    update(ref, data) {
      ops.push({ type: 'update', ref, data });
      return this;
    },
    delete(ref) {
      ops.push({ type: 'delete', ref });
      return this;
    },
    commit() {
      return commitOps(ops);
    },
  };
}

// ---------- Local Auth ----------

export interface User {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  displayName: string | null;
  isAnonymous: boolean;
  tenantId: string | null;
  providerData: Array<{ providerId: string; email: string | null }>;
}

interface LocalAccount {
  uid: string;
  email: string;
  displayName: string;
  active: boolean;
  salt?: string;
  passwordHash?: string;
  /** Legacy plaintext password; migrated to a hash on the next successful login. */
  password?: string;
}

const OWNER_EMAIL = ADMIN_EMAIL.toLowerCase();
const PBKDF2_ITERATIONS = 100_000;
const OWNER_MIN_PASSWORD_LENGTH = 8;

function loadAccounts(): LocalAccount[] {
  const raw = safeRead(AUTH_KEY);
  if (!raw) {
    // No password is seeded: the owner must set one on first run.
    const initial: LocalAccount[] = [
      {
        uid: OWNER_UID,
        email: OWNER_EMAIL,
        displayName: 'Organization Owner',
        active: true,
      },
    ];
    safeWrite(AUTH_KEY, JSON.stringify(initial));
    return initial;
  }
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalAccount[]) : [];
  } catch {
    return [];
  }
}

function saveAccounts(accounts: LocalAccount[]): void {
  if (!safeWrite(AUTH_KEY, JSON.stringify(accounts))) {
    throw new Error('Could not save account data: local storage is full or unavailable.');
  }
}

function toHex(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function randomSalt(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromHex(saltHex), iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    keyMaterial,
    256
  );
  return toHex(bits);
}

function sameHash(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function setAccountPassword(account: LocalAccount, password: string): Promise<void> {
  const salt = randomSalt();
  account.salt = salt;
  account.passwordHash = await hashPassword(password, salt);
  delete account.password;
}

async function verifyAccountPassword(
  account: LocalAccount,
  password: string,
  accounts: LocalAccount[]
): Promise<boolean> {
  if (account.passwordHash && account.salt) {
    return sameHash(await hashPassword(password, account.salt), account.passwordHash);
  }
  // Legacy plaintext account: verify once, then upgrade to a hash and drop the plaintext.
  if (account.password && account.password === password) {
    await setAccountPassword(account, password);
    saveAccounts(accounts);
    return true;
  }
  return false;
}

export function isOwnerSetupRequired(): boolean {
  const owner = loadAccounts().find((a) => a.uid === OWNER_UID);
  if (!owner) return true;
  return !owner.passwordHash && !owner.password;
}

/** First-run owner password setup. Signs the owner in on success. */
export async function setupOwnerPassword(password: string): Promise<void> {
  if (password.length < OWNER_MIN_PASSWORD_LENGTH) {
    throw authError(
      'auth/weak-password',
      `Owner password must be at least ${OWNER_MIN_PASSWORD_LENGTH} characters.`
    );
  }
  const accounts = loadAccounts();
  const owner = accounts.find((a) => a.uid === OWNER_UID);
  if (!owner) throw authError('auth/user-not-found', 'Owner account not found.');
  await setAccountPassword(owner, password);
  saveAccounts(accounts);
  if (!safeWrite(SESSION_KEY, owner.uid)) {
    throw new Error('Could not start a session: local storage is unavailable.');
  }
  emitAuth();
}

function toUser(account: LocalAccount): User {
  return {
    uid: account.uid,
    email: account.email,
    emailVerified: true,
    displayName: account.displayName || null,
    isAnonymous: false,
    tenantId: null,
    providerData: [{ providerId: 'password', email: account.email }],
  };
}

function currentUser(): User | null {
  const uid = safeRead(SESSION_KEY);
  if (!uid) return null;
  const account = loadAccounts().find((a) => a.uid === uid && a.active);
  return account ? toUser(account) : null;
}

const authListeners = new Set<(user: User | null) => void>();

function emitAuth(): void {
  const user = currentUser();
  for (const cb of authListeners) cb(user);
}

export function onAuthStateChanged(_auth: unknown, cb: (user: User | null) => void): () => void {
  authListeners.add(cb);
  cb(currentUser());
  return () => {
    authListeners.delete(cb);
  };
}

export const auth = {
  get currentUser(): User | null {
    return currentUser();
  },
};
export const googleProvider = { setCustomParameters: () => undefined };
export const inMemoryPersistence = { type: 'NONE' as const };

export function getAuth(): typeof auth {
  return auth;
}

export function initializeAuth(): typeof auth {
  return auth;
}

function authError(code: string, message: string): Error {
  const err = new Error(message) as Error & { code: string };
  err.code = code;
  return err;
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase().includes('@')
    ? input.trim().toLowerCase()
    : `${input.trim().toLowerCase()}@${STAFF_AUTH_DOMAIN}`;
}

export async function signInWithGoogle(): Promise<{ user: User }> {
  throw authError(
    'auth/operation-not-allowed',
    'Quick owner login is disabled. Sign in with your username and password.'
  );
}

export function signInWithPopup(): Promise<{ user: User }> {
  return signInWithGoogle();
}

export async function signInWithEmailAndPassword(
  usernameOrEmail: string,
  password: string
): Promise<{ user: User }> {
  const email = normalizeEmail(usernameOrEmail);
  const accounts = loadAccounts();
  const account = accounts.find((a) => a.email.toLowerCase() === email);
  if (!account || !account.active) {
    throw authError('auth/invalid-credential', 'Invalid username or password.');
  }
  const ok = await verifyAccountPassword(account, password, accounts);
  if (!ok) {
    throw authError('auth/invalid-credential', 'Invalid username or password.');
  }
  if (!safeWrite(SESSION_KEY, account.uid)) {
    throw new Error('Could not start a session: local storage is unavailable.');
  }
  emitAuth();
  return { user: toUser(account) };
}

export async function createUserWithEmailAndPassword(
  usernameOrEmail: string,
  password: string
): Promise<{ user: User }> {
  const email = normalizeEmail(usernameOrEmail);
  const accounts = loadAccounts();
  if (accounts.some((a) => a.email.toLowerCase() === email)) {
    throw authError('auth/email-already-in-use', `Username "${email}" is already registered.`);
  }
  if (password.length < 6) {
    throw authError('auth/weak-password', 'Password must be at least 6 characters.');
  }
  const account: LocalAccount = {
    uid: `LOCAL_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    email,
    displayName: email.split('@')[0],
    active: true,
  };
  await setAccountPassword(account, password);
  accounts.push(account);
  saveAccounts(accounts);
  return { user: toUser(account) };
}

export async function signOut(): Promise<void> {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
  emitAuth();
}

// Reload when another tab updates the local database.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === DB_KEY) {
      store = loadStore();
      for (const coll of Object.keys(store)) notifyListeners(coll);
    }
    if (e.key === SESSION_KEY || e.key === AUTH_KEY) emitAuth();
  });
}
