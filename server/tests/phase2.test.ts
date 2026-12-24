import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { StagingCbmsTransport, processCbmsQueue } from '../src/cbms/worker';
import { cbmsJobs, guestKyc, kycAccessLog } from '../src/db/schema';
import { login, resetDb, setupTestDb } from './helpers';

process.env.KYC_ENCRYPTION_KEY ??= '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.KYC_RETENTION_YEARS ??= '3';

let ctx: Awaited<ReturnType<typeof setupTestDb>>;
let token: string;
const auth = () => ({ authorization: `Bearer ${token}` });

const kycBody = {
  id: 'KYC_TEST_1',
  guestName: 'Ram Bahadur',
  documentType: 'citizenship',
  documentNumber: '123456789012',
  nationality: 'Nepali',
  address: 'Pokhara-6',
  phone: '9801000000',
  reason: 'Check-in',
};

beforeAll(async () => {
  ctx = await setupTestDb();
});

afterAll(async () => {
  await ctx.app.close();
  await ctx.pool.end();
});

beforeEach(async () => {
  await resetDb(ctx.db);
  token = await login(ctx.app, 'admin', 'adminPass123');
});

async function createAndPayOrder() {
  const created = await ctx.app.inject({
    method: 'POST',
    url: '/orders',
    headers: auth(),
    payload: { items: [{ name: 'Thali', qty: 1, unitPrice: 500 }] },
  });
  const orderId = (created.json().order as { id: string }).id;
  const paid = await ctx.app.inject({
    method: 'POST',
    url: `/orders/${orderId}/pay`,
    headers: auth(),
    payload: { payments: [{ method: 'cash', amount: 1000 }] },
  });
  return { orderId, invoice: paid.json().invoice as { id: string; fiscalInvoiceNo: string } };
}

describe('CBMS queue', () => {
  it('enqueues one job per issued invoice with a formatted BS date', async () => {
    await createAndPayOrder();
    const jobs = await ctx.db.select().from(cbmsJobs);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toBe('local_ready');
    expect((jobs[0].payload as { invoiceNo: string }).invoiceNo).toMatch(/^INV-/);
    expect((jobs[0].payload as { bsDate: string }).bsDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('processes queued jobs through the staging transport and marks them synced', async () => {
    await createAndPayOrder();
    const res = await ctx.app.inject({ method: 'POST', url: '/cbms/process', headers: auth() });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ synced: 1, failed: 0, transport: 'staging' });

    const jobs = await ctx.db.select().from(cbmsJobs);
    expect(jobs[0].status).toBe('synced');
    expect(jobs[0].attempts).toBe(1);

    const again = await ctx.app.inject({ method: 'POST', url: '/cbms/process', headers: auth() });
    expect(again.json()).toMatchObject({ processed: 0, synced: 0 });
  });

  it('retries failed jobs with backoff and eventually succeeds', async () => {
    await createAndPayOrder();
    let shouldFail = true;
    const flaky = {
      name: 'flaky',
      submit: async () => {
        if (shouldFail) throw new Error('temporary outage');
      },
    };

    const first = await processCbmsQueue(ctx.db, flaky);
    expect(first.failed).toBe(1);
    let [job] = await ctx.db.select().from(cbmsJobs);
    expect(job.status).toBe('failed');
    expect(job.attempts).toBe(1);
    expect(job.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());

    shouldFail = false;
    // Force due time into the past to simulate the backoff window elapsing.
    await ctx.db
      .update(cbmsJobs)
      .set({ status: 'local_ready', nextAttemptAt: new Date(Date.now() - 1000) });
    const second = await processCbmsQueue(ctx.db, flaky);
    expect(second.synced).toBe(1);
    [job] = await ctx.db.select().from(cbmsJobs);
    expect(job.status).toBe('synced');
    expect(job.attempts).toBe(2);
  });

  it('requires manager/admin to trigger processing', async () => {
    const cashierToken = await login(ctx.app, 'cashier', 'cashierPass123');
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/cbms/process',
      headers: { authorization: `Bearer ${cashierToken}` },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('KYC encryption, RBAC and audit', () => {
  it('encrypts sensitive fields at rest', async () => {
    const res = await ctx.app.inject({ method: 'POST', url: '/kyc', headers: auth(), payload: kycBody });
    expect(res.statusCode).toBe(201);

    const [row] = await ctx.db.select().from(guestKyc).where(eq(guestKyc.id, kycBody.id));
    expect(row.encryptedPayload).not.toContain('123456789012');
    expect(row.encryptedPayload).not.toContain('Pokhara');

    const read = await ctx.app.inject({ method: 'GET', url: '/kyc', headers: auth() });
    expect(read.statusCode).toBe(200);
    expect(read.json().records[0]).toMatchObject({
      guestName: 'Ram Bahadur',
      documentNumber: '123456789012',
      address: 'Pokhara-6',
    });
  });

  it('audits every create, list, read and delete', async () => {
    await ctx.app.inject({ method: 'POST', url: '/kyc', headers: auth(), payload: kycBody });
    await ctx.app.inject({ method: 'GET', url: '/kyc', headers: auth() });
    await ctx.app.inject({ method: 'GET', url: `/kyc/${kycBody.id}`, headers: auth() });
    await ctx.app.inject({ method: 'DELETE', url: `/kyc/${kycBody.id}`, headers: auth() });

    const logs = await ctx.db.select().from(kycAccessLog);
    expect(logs.map((l) => l.action)).toEqual(expect.arrayContaining(['create', 'list', 'read', 'delete']));
    expect(logs.every((l) => l.actorId !== null)).toBe(true);
  });

  it('denies cashier access to KYC records', async () => {
    const cashierToken = await login(ctx.app, 'cashier', 'cashierPass123');
    const res = await ctx.app.inject({
      method: 'GET',
      url: '/kyc',
      headers: { authorization: `Bearer ${cashierToken}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it('purges records past the configured retention window', async () => {
    await ctx.app.inject({ method: 'POST', url: '/kyc', headers: auth(), payload: kycBody });
    await ctx.db
      .update(guestKyc)
      .set({ expiresAt: new Date(Date.now() - 86_400_000) })
      .where(eq(guestKyc.id, kycBody.id));

    const purge = await ctx.app.inject({ method: 'POST', url: '/kyc/purge-expired', headers: auth() });
    expect(purge.statusCode).toBe(200);
    expect(purge.json().purged).toBe(1);

    const list = await ctx.app.inject({ method: 'GET', url: '/kyc', headers: auth() });
    expect(list.json().records).toHaveLength(0);
  });
});

describe('overview', () => {
  it('reports server-authoritative totals', async () => {
    await createAndPayOrder();
    const res = await ctx.app.inject({ method: 'GET', url: '/overview', headers: auth() });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      orders: { totalOrders: 1, paidOrders: 1 },
      invoices: 1,
      cbms: { pending: 1 },
    });
  });
});
