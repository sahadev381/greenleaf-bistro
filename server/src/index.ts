import { buildApp } from './app';
import { createDb } from './db';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is required');

const port = Number(process.env.PORT ?? 4000);
const { db, pool } = createDb(databaseUrl);
const app = buildApp(db);

const shutdown = async () => {
  await app.close();
  await pool.end();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port, host: '0.0.0.0' });
console.log(`Greenleaf API listening on http://localhost:${port}`);
