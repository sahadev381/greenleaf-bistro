import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { createDb } from './index';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is required');
}

const { db, pool } = createDb(url);
await migrate(db, { migrationsFolder: './drizzle' });
await pool.end();
console.log('Migrations applied.');
