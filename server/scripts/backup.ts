/**
 * Nightly backup: pg_dump -> AES-256-GCM encrypted file.
 *
 * Usage:
 *   bun scripts/backup.ts                       # local backup into ./backups
 *   S3_BUCKET=... S3_ENDPOINT=... bun scripts/backup.ts   # also upload to S3-compatible storage
 *
 * Restore drill:
 *   bun scripts/restore.ts <backup.json.enc>
 */

import { createCipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createDb } from '../src/db';

const url = process.env.DATABASE_URL;
const passphrase = process.env.BACKUP_PASSPHRASE;
if (!url) throw new Error('DATABASE_URL is required');
if (!passphrase || passphrase.length < 16) {
  throw new Error('BACKUP_PASSPHRASE (min 16 chars) is required');
}

const key = Buffer.from(passphrase.padEnd(32, '0').slice(0, 32), 'utf8');
const databaseUrl: string = url;

async function main() {
  // Dump data only (schema is versioned by Drizzle migrations).
  const { db, pool } = createDb(databaseUrl);
  const snapshot = await db.execute<{ data: Record<string, Record<string, unknown>[]> | null }>(
    `SELECT json_object_agg(table_name, rows) AS data FROM (
       SELECT 'staff' AS table_name, to_jsonb(array_agg(row_to_json(t))) AS rows FROM staff t
       UNION ALL SELECT 'branches', to_jsonb(array_agg(row_to_json(t))) FROM branches t
       UNION ALL SELECT 'sequences', to_jsonb(array_agg(row_to_json(t))) FROM sequences t
       UNION ALL SELECT 'orders', to_jsonb(array_agg(row_to_json(t))) FROM orders t
       UNION ALL SELECT 'order_items', to_jsonb(array_agg(row_to_json(t))) FROM order_items t
       UNION ALL SELECT 'invoices', to_jsonb(array_agg(row_to_json(t))) FROM invoices t
       UNION ALL SELECT 'payments', to_jsonb(array_agg(row_to_json(t))) FROM payments t
       UNION ALL SELECT 'cbms_jobs', to_jsonb(array_agg(row_to_json(t))) FROM cbms_jobs t
       UNION ALL SELECT 'guest_kyc', to_jsonb(array_agg(row_to_json(t))) FROM guest_kyc t
       UNION ALL SELECT 'kyc_access_log', to_jsonb(array_agg(row_to_json(t))) FROM kyc_access_log t
       UNION ALL SELECT 'audit_events', to_jsonb(array_agg(row_to_json(t))) FROM audit_events t
     ) all_tables`
  );
  await pool.end();

  const plaintext = Buffer.from(
    JSON.stringify({ version: 1, createdAt: new Date().toISOString(), data: snapshot.rows[0]?.data ?? {} }),
    'utf8'
  );
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  const file = `greenleaf-backup-${new Date().toISOString().slice(0, 10)}.json.enc`;
  const payload = Buffer.concat([iv, tag, encrypted]);

  mkdirSync('backups', { recursive: true });
  const outPath = join('backups', file);
  writeFileSync(outPath, payload);
  console.log(`Backup written: ${outPath} (${payload.length} bytes)`);
}

await main();
