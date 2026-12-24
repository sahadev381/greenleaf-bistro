/**
 * Restore encrypted backup into the current database (restore drill).
 * Usage: BACKUP_PASSPHRASE=... bun scripts/restore.ts backups/<file>.json.enc
 */

import { createDecipheriv } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { createDb } from '../src/db';

const file = process.argv[2];
const passphrase = process.env.BACKUP_PASSPHRASE;
const url = process.env.DATABASE_URL;
if (!file || !passphrase || !url) {
  throw new Error('Usage: BACKUP_PASSPHRASE=... bun scripts/restore.ts <backup-file>');
}

const key = Buffer.from(passphrase.padEnd(32, '0').slice(0, 32), 'utf8');
const raw = readFileSync(file);
const iv = raw.subarray(0, 12);
const tag = raw.subarray(12, 28);
const ciphertext = raw.subarray(28);
const decipher = createDecipheriv('aes-256-gcm', key, iv);
decipher.setAuthTag(tag);
const parsed = JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')) as {
  version: number;
  createdAt: string;
  data: Record<string, Record<string, unknown>[]>;
};

const { db, pool } = createDb(url);
await db.transaction(async (tx) => {
  // Truncate in FK-safe order and re-insert from backup.
  await tx.execute(
    sql`TRUNCATE kyc_access_log, guest_kyc, cbms_jobs, sessions, payments, order_items, invoices, orders, audit_events, sequences, staff, branches RESTART IDENTITY CASCADE`
  );
  const order = [
    'branches',
    'staff',
    'sequences',
    'orders',
    'order_items',
    'invoices',
    'payments',
    'cbms_jobs',
    'guest_kyc',
    'kyc_access_log',
    'audit_events',
  ];
  for (const name of order) {
    const rows = parsed.data[name] ?? [];
    for (const row of rows) {
      const cols = Object.keys(row);
      const values = Object.values(row);
      const colsSql = sql.raw(cols.map((c) => `"${c}"`).join(', '));
      const valuesSql = sql.join(
        values.map((v) => (v === null ? sql`NULL` : sql`${typeof v === 'object' ? JSON.stringify(v) : v}`)),
        sql`, `
      );
      await tx.execute(sql`INSERT INTO ${sql.identifier(name)} (${colsSql}) VALUES (${valuesSql})`);
    }
  }
});
// Re-sync bigserial sequences after copying explicit ids back in.
for (const table of ['audit_events', 'cbms_jobs', 'kyc_access_log']) {
  await db.execute(
    sql.raw(
      `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1), (SELECT COUNT(*) > 0 FROM ${table}))`
    )
  );
}
await pool.end();
console.log(`Restored backup from ${parsed.createdAt} into ${url}`);
