import { eq } from 'drizzle-orm';
import { createDb } from './db';
import { branches, staff } from './db/schema';
import { hashPassword } from './auth/passwords';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const ownerUsername = (process.env.OWNER_USERNAME ?? 'admin').trim().toLowerCase();
const ownerEmail = (process.env.OWNER_EMAIL ?? 'owner@example.com').trim().toLowerCase();
const ownerPassword = process.env.OWNER_PASSWORD;
const ownerDisplayName = process.env.OWNER_DISPLAY_NAME ?? 'Organization Owner';

if (!ownerPassword || ownerPassword.length < 8) {
  throw new Error('OWNER_PASSWORD (min 8 chars) is required to seed the owner account.');
}

const { db, pool } = createDb(databaseUrl);

await db
  .insert(branches)
  .values({ id: 'BR_MAIN', code: 'JHM', name: 'Jhamsikhel Flagship' })
  .onConflictDoNothing();

const [existing] = await db.select().from(staff).where(eq(staff.username, ownerUsername)).limit(1);
if (existing) {
  console.log(`Owner @${ownerUsername} already exists (${existing.email}).`);
} else {
  const { salt, hash } = await hashPassword(ownerPassword);
  await db.insert(staff).values({
    username: ownerUsername,
    email: ownerEmail,
    displayName: ownerDisplayName,
    role: 'admin',
    passwordSalt: salt,
    passwordHash: hash,
  });
  console.log(`Seeded owner @${ownerUsername} (${ownerEmail}).`);
}

await pool.end();
