import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { buildApp } from '../src/app';
import { hashPassword } from '../src/auth/passwords';
import { createDb } from '../src/db';
import { branches, staff } from '../src/db/schema';

export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgres://greenleaf:greenleaf_dev@localhost:5433/greenleaf_test';

const MIGRATIONS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'drizzle');

export async function setupTestDb() {
  const { db, pool } = createDb(TEST_DATABASE_URL);
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  const app = buildApp(db);
  await app.ready();
  return { db, pool, app };
}

export async function resetDb(db: Awaited<ReturnType<typeof setupTestDb>>['db']) {
  await db.execute(
    sql`TRUNCATE kyc_access_log, guest_kyc, cbms_jobs, sessions, invoices, payments, order_items, orders, sequences, audit_events, staff, branches RESTART IDENTITY CASCADE`
  );
  const admin = await hashPassword('adminPass123');
  const cashier = await hashPassword('cashierPass123');
  await db.insert(staff).values([
    {
      username: 'admin',
      email: 'owner@test.local',
      displayName: 'Owner',
      role: 'admin',
      passwordSalt: admin.salt,
      passwordHash: admin.hash,
    },
    {
      username: 'cashier',
      email: 'cashier@test.local',
      displayName: 'Cashier',
      role: 'cashier',
      passwordSalt: cashier.salt,
      passwordHash: cashier.hash,
    },
  ]);
  await db.insert(branches).values({ id: 'BR_MAIN', code: 'JHM', name: 'Test Branch' }).onConflictDoNothing();
}

export async function login(
  app: Awaited<ReturnType<typeof setupTestDb>>['app'],
  username: string,
  password: string
): Promise<string> {
  const res = await app.inject({ method: 'POST', url: '/auth/login', payload: { username, password } });
  if (res.statusCode !== 200) throw new Error(`login failed: ${res.statusCode} ${res.body}`);
  return (res.json() as { token: string }).token;
}
