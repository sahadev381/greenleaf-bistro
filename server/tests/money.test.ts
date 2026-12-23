import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { invoices, orders } from '../src/db/schema';
import { login, resetDb, setupTestDb } from './helpers';

let ctx: Awaited<ReturnType<typeof setupTestDb>>;
let token: string;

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

const auth = () => ({ authorization: `Bearer ${token}` });

async function createOrder(items = [{ name: 'Chicken Momo', qty: 2, unitPrice: 250 }]) {
  const res = await ctx.app.inject({
    method: 'POST',
    url: '/orders',
    headers: auth(),
    payload: { items },
  });
  expect(res.statusCode).toBe(201);
  return res.json().order as { id: string; orderNumber: number; subtotal: string; fiscalYear: string };
}

describe('orders', () => {
  it('creates sequential order numbers per branch and fiscal year', async () => {
    const a = await createOrder();
    const b = await createOrder();
    expect(b.orderNumber).toBe(a.orderNumber + 1);
  });

  it('rejects invalid bodies', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/orders',
      headers: auth(),
      payload: { items: [] },
    });
    expect(res.statusCode).toBe(400);
  });

  it('persists line items and reads them back', async () => {
    const order = await createOrder([
      { name: 'Momo', qty: 2, unitPrice: 100 },
      { name: 'Chiya', qty: 1, unitPrice: 50 },
    ]);
    const res = await ctx.app.inject({ method: 'GET', url: `/orders/${order.id}`, headers: auth() });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.items).toHaveLength(2);
    expect(Number(body.order.subtotal)).toBe(250);
  });

  it('requires authentication', async () => {
    const res = await ctx.app.inject({ method: 'GET', url: '/orders' });
    expect(res.statusCode).toBe(401);
  });
});

describe('settlement', () => {
  it('issues a fiscal invoice and locks the order', async () => {
    const order = await createOrder();
    const res = await ctx.app.inject({
      method: 'POST',
      url: `/orders/${order.id}/pay`,
      headers: auth(),
      payload: { payments: [{ method: 'cash', amount: 1000 }] },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.invoice.fiscalInvoiceNo).toMatch(/^INV-\d{4}\/\d{2}-0001$/);
    expect(body.invoice.locked).toBe(true);

    const [stored] = await ctx.db.select().from(orders).where(eq(orders.id, order.id));
    expect(stored.paymentStatus).toBe('paid');
  });

  it('rejects insufficient payment and does not consume a sequence number', async () => {
    const order = await createOrder();
    const res = await ctx.app.inject({
      method: 'POST',
      url: `/orders/${order.id}/pay`,
      headers: auth(),
      payload: { payments: [{ method: 'cash', amount: 10 }] },
    });
    expect(res.statusCode).toBe(400);

    const ok = await ctx.app.inject({
      method: 'POST',
      url: `/orders/${order.id}/pay`,
      headers: auth(),
      payload: { payments: [{ method: 'cash', amount: 1000 }] },
    });
    expect(ok.statusCode).toBe(200);
    // A rolled-back settlement must not burn a number: this is the first invoice.
    expect(ok.json().invoice.seq).toBe(1);
  });

  it('refuses to pay the same order twice', async () => {
    const order = await createOrder();
    const first = await ctx.app.inject({
      method: 'POST',
      url: `/orders/${order.id}/pay`,
      headers: auth(),
      payload: { payments: [{ method: 'cash', amount: 1000 }] },
    });
    expect(first.statusCode).toBe(200);
    const second = await ctx.app.inject({
      method: 'POST',
      url: `/orders/${order.id}/pay`,
      headers: auth(),
      payload: { payments: [{ method: 'cash', amount: 1000 }] },
    });
    expect(second.statusCode).toBe(409);
  });

  it('is idempotent when clientOpId is retried', async () => {
    const order = await createOrder();
    const payload = {
      payments: [{ method: 'digital', amount: 1000, reference: 'TXN-1' }],
      clientOpId: 'op-retry-0001',
    };
    const first = await ctx.app.inject({
      method: 'POST',
      url: `/orders/${order.id}/pay`,
      headers: auth(),
      payload,
    });
    const second = await ctx.app.inject({
      method: 'POST',
      url: `/orders/${order.id}/pay`,
      headers: auth(),
      payload,
    });
    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(second.json().replayed).toBe(true);
    expect(second.json().invoice.id).toBe(first.json().invoice.id);
  });

  it('never issues duplicate invoice numbers under concurrent settlement', async () => {
    const N = 12;
    const created = await Promise.all(Array.from({ length: N }, () => createOrder()));
    const results = await Promise.all(
      created.map((order) =>
        ctx.app.inject({
          method: 'POST',
          url: `/orders/${order.id}/pay`,
          headers: auth(),
          payload: { payments: [{ method: 'cash', amount: 1000 }] },
        })
      )
    );

    expect(results.every((r) => r.statusCode === 200)).toBe(true);
    const numbers = results.map((r) => r.json().invoice.fiscalInvoiceNo as string);
    expect(new Set(numbers).size).toBe(N);

    const seqs = results.map((r) => r.json().invoice.seq as number).sort((a, b) => a - b);
    expect(seqs).toEqual(Array.from({ length: N }, (_, i) => i + 1));

    const stored = await ctx.db.select().from(invoices);
    expect(stored).toHaveLength(N);
  });
});
