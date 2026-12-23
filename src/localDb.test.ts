import { beforeAll, describe, expect, it } from 'vitest';

type LocalDb = typeof import('./localDb');
let ldb: LocalDb;

function installLocalStorage() {
  const map = new Map<string, string>();
  const storage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
    key: (i: number) => Array.from(map.keys())[i] ?? null,
    get length() {
      return map.size;
    },
  };
  (globalThis as unknown as { localStorage: typeof storage }).localStorage = storage;
}

beforeAll(async () => {
  installLocalStorage();
  ldb = await import('./localDb');
});

function coll(name: string) {
  return ldb.collection(null, name);
}

describe('query ordering and limits', () => {
  it('orders numerically, applies limit, and keeps missing values last in both directions', async () => {
    const ref = (id: string) => ldb.doc(ldb.db, coll('test_order'), id);
    await ldb.setDoc(ref('A'), { rank: 2, name: 'beta' });
    await ldb.setDoc(ref('B'), { rank: 10, name: 'alpha' });
    await ldb.setDoc(ref('C'), { rank: 1, name: 'gamma' });
    await ldb.setDoc(ref('D'), { name: 'no-rank' });

    const asc = ldb.query(coll('test_order'), ldb.orderBy('rank', 'asc'));
    const ascIds = await new Promise<string[]>((resolve) => {
      ldb.onSnapshot(asc, (snap) => resolve(snap.docs.map((d) => d.id)));
    });
    expect(ascIds).toEqual(['C', 'A', 'B', 'D']);

    const descTop2 = ldb.query(coll('test_order'), ldb.orderBy('rank', 'desc'), ldb.limit(2));
    const descIds = await new Promise<string[]>((resolve) => {
      ldb.onSnapshot(descTop2, (snap) => resolve(snap.docs.map((d) => d.id)));
    });
    expect(descIds).toEqual(['B', 'A']);
  });

  it('re-emits the subscribed query (order + limit preserved) after a write', async () => {
    const seen: string[][] = [];
    const unsub = ldb.onSnapshot(
      ldb.query(coll('test_order'), ldb.orderBy('rank', 'desc'), ldb.limit(2)),
      (snap) => seen.push(snap.docs.map((d) => d.id))
    );
    await ldb.setDoc(ldb.doc(ldb.db, coll('test_order'), 'E'), { rank: 99 });
    unsub();
    expect(seen[0]).toEqual(['B', 'A']);
    expect(seen[seen.length - 1]).toEqual(['E', 'B']);
  });
});

describe('write semantics', () => {
  it('updateDoc refuses to create a missing document', async () => {
    await expect(ldb.updateDoc(ldb.doc(ldb.db, coll('test_order'), 'MISSING'), { x: 1 })).rejects.toThrow(
      /No document to update/
    );
  });

  it('writeBatch applies set, update and delete atomically', async () => {
    const base = (id: string) => ldb.doc(ldb.db, coll('test_batch'), id);
    await ldb.setDoc(base('KEEP'), { v: 1 });
    await ldb.setDoc(base('DEL'), { v: 1 });

    const batch = ldb.writeBatch(null);
    batch.set(base('NEW'), { v: 2 });
    batch.update(base('KEEP'), { v: 5 });
    batch.delete(base('DEL'));
    await batch.commit();

    const snap = await ldb.getDoc(base('KEEP'));
    expect(snap.data().v).toBe(5);
    expect((await ldb.getDoc(base('NEW'))).exists()).toBe(true);
    expect((await ldb.getDoc(base('DEL'))).exists()).toBe(false);
  });

  it('rejects and rolls back when storage is full', async () => {
    const storage = (globalThis as unknown as { localStorage: { setItem(k: string, v: string): void } })
      .localStorage;
    const original = storage.setItem;
    const ref = ldb.doc(ldb.db, coll('test_quota'), 'Q1');
    storage.setItem = () => {
      throw new Error('quota exceeded');
    };
    try {
      await expect(ldb.setDoc(ref, { v: 1 })).rejects.toMatchObject({ code: 'storage/full' });
    } finally {
      storage.setItem = original;
    }
    expect((await ldb.getDoc(ref)).exists()).toBe(false);
  });

  it('round-trips a full JSON database export', async () => {
    const json = ldb.exportDatabaseJson();
    expect(() => JSON.parse(json)).not.toThrow();
    expect(ldb.importDatabaseJson(json)).toBeGreaterThan(0);
  });
});

describe('local auth', () => {
  it('hashes passwords and verifies them on sign-in', async () => {
    const cred = await ldb.createUserWithEmailAndPassword('cashier.test', 'secret123');
    expect(cred.user.email).toBe('cashier.test@staff.greenleaf.app');

    const ok = await ldb.signInWithEmailAndPassword('cashier.test', 'secret123');
    expect(ok.user.uid).toBe(cred.user.uid);

    await expect(ldb.signInWithEmailAndPassword('cashier.test', 'wrong-pass')).rejects.toMatchObject({
      code: 'auth/invalid-credential',
    });
  });

  it('never stores a plaintext password after creation', async () => {
    await ldb.createUserWithEmailAndPassword('hash.check', 'anotherSecret');
    const raw = (globalThis as unknown as { localStorage: { getItem(k: string): string | null } })
      .localStorage.getItem('greenleaf_local_auth_v1');
    expect(raw).not.toBeNull();
    expect(raw).not.toContain('anotherSecret');
  });

  it('rejects the removed passwordless quick login', async () => {
    await expect(ldb.signInWithGoogle()).rejects.toMatchObject({
      code: 'auth/operation-not-allowed',
    });
  });
});
