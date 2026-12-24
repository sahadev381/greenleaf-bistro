import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { cbmsJobs, orders } from '../src/db/schema';
import { computeOrderTotals } from '../src/routes/submitOrder';
import { login, resetDb, setupTestDb } from './helpers';

let ctx: Awaited<ReturnType<typeof setupTestDb>>;
let token: string;
const auth = () => ({ authorization: `Bearer ${token}` });

const basePayload = {
  source: 'pos',
  fulfillment: 'dine_in',
  tableNumber: 4,
  items: [
    { sku: 'MOMO', name: 'Chicken Momo', station: 'Hot Kitchen', price: 250, qty: 2, unitCost: 90 },
    { sku: 'CHIYA', name: 'Masala Chiya', station: 'Espresso Bar', price: 100, qty: 1 },
  ],
  discount: 50,
  taxRate: 0.13,
  taxInclusive: false,
  markPaid: true,
  payments: [{ method: 'cash', amount: 1000 }],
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
  token = await login(ctx.app, 'cashier', 'cashierPass123');
});

describe('computeOrderTotals', () => {
  it('computes exclusive VAT correctly', () => {
    const totals = computeOrderTotals(basePayload as Parameters<typeof computeOrderTotals>[0]);
    expect(totals.subtotal).toBe('600.00');
    expect(totals.tax).toBe('71.50'); // (600 - 50) * 13%
    expect(totals.total).toBe('621.50');
  });
});

describe('POST /orders/submit', () => {
  it('creates the order, fiscal invoice, payment, CBMS job and detail snapshot', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/orders/submit',
      headers: auth(),
      payload: { ...basePayload, clientOpId: 'pos-op-0001' },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.order.orderNumber).toBe(1);
    expect(body.fiscalInvoiceNo).toMatch(/^INV-\d{4}\/\d{2}-0001$/);
    expect((body.order.detail as { items: unknown[] }).items).toHaveLength(2);

    const [stored] = await ctx.db.select().from(orders).where(eq(orders.id, body.order.id));
    expect(stored.total).toBe('621.50');
    expect(stored.paymentStatus).toBe('paid');
    const jobs = await ctx.db.select().from(cbmsJobs);
    expect(jobs).toHaveLength(1);
    expect(jobs[0].status).toBe('local_ready');
  });

  it('rejects payment that does not cover the server-computed total', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/orders/submit',
      headers: auth(),
      payload: { ...basePayload, payments: [{ method: 'cash', amount: 100 }] },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().error).toBe('insufficient_payment');
  });

  it('is idempotent on clientOpId retry', async () => {
    const payload = { ...basePayload, clientOpId: 'pos-op-retry-1' };
    const first = await ctx.app.inject({ method: 'POST', url: '/orders/submit', headers: auth(), payload });
    const second = await ctx.app.inject({ method: 'POST', url: '/orders/submit', headers: auth(), payload });
    expect(first.statusCode).toBe(201);
    expect(second.statusCode).toBe(200);
    expect(second.json().order.id).toBe(first.json().order.id);
    expect(second.json().replayed).toBe(true);
  });

  it('never duplicates invoice numbers under 10 concurrent POS submissions', async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, i) =>
        ctx.app.inject({
          method: 'POST',
          url: '/orders/submit',
          headers: auth(),
          payload: { ...basePayload, tableNumber: i + 1, clientOpId: `pos-conc-${i}` },
        })
      )
    );
    expect(results.every((r) => r.statusCode === 201)).toBe(true);
    const nums = results.map((r) => r.json().fiscalInvoiceNo as string);
    expect(new Set(nums).size).toBe(10);
    expect(nums.sort()[0]).toMatch(/0001$/);
    expect(nums.sort()[9]).toMatch(/0010$/);
  });

  it('denies kitchen role from submitting paid POS orders', async () => {
    const { hashPassword } = await import('../src/auth/passwords');
    const { staff } = await import('../src/db/schema');
    const c = await hashPassword('kitchenPass123');
    await ctx.db.insert(staff).values({
      username: 'kitchen1',
      email: 'kitchen@test.local',
      displayName: 'Kitchen',
      role: 'kitchen',
      passwordSalt: c.salt,
      passwordHash: c.hash,
    });
    const kitchenToken = await login(ctx.app, 'kitchen1', 'kitchenPass123');
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/orders/submit',
      headers: { authorization: `Bearer ${kitchenToken}` },
      payload: basePayload,
    });
    expect(res.statusCode).toBe(403);
  });
});
