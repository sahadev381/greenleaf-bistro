import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Database } from '../db';
import { auditEvents, branches, invoices, orderItems, orders, payments } from '../db/schema';
import { makeAuthenticate, requireRole } from '../auth/middleware';
import { enqueueCbmsJob } from '../cbms/worker';
import { HttpError } from '../errors';
import { publishChange } from '../events';
import { allocateSequence } from '../sequences';
import { buildFiscalInvoiceNo, getBsFiscalYear } from '../utils/fiscal';

const DEFAULT_BRANCH = 'BR_MAIN';

const lineSchema = z.object({
  menuId: z.string().max(64).optional(),
  name: z.string().trim().min(1).max(120),
  qty: z.number().int().min(1).max(1000),
  unitPrice: z.number().min(0).max(10_000_000),
});

const createOrderBody = z.object({
  branchId: z.string().max(32).optional(),
  source: z.enum(['pos', 'table_qr', 'online', 'phone']).optional(),
  fulfillment: z.enum(['dine_in', 'takeaway', 'delivery', 'room_service']).optional(),
  tableNumber: z.number().int().min(1).max(500).optional(),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(32).optional(),
  notes: z.string().max(500).optional(),
  items: z.array(lineSchema).min(1).max(200),
});

const payOrderBody = z.object({
  payments: z
    .array(
      z.object({
        method: z.enum(['cash', 'card', 'digital', 'fonepay', 'esewa', 'khalti']),
        amount: z.number().min(0),
        reference: z.string().max(120).optional(),
      })
    )
    .min(1)
    .max(5),
  discount: z.number().min(0).max(1_000_000).optional(),
  taxRate: z.number().min(0).max(0.5).optional(),
  invoicePrefix: z.string().max(12).optional(),
  /** Idempotency key: a retried request returns the original invoice instead of a duplicate. */
  clientOpId: z.string().min(8).max(80).optional(),
});

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

function money(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

async function audit(
  tx: Parameters<Parameters<Database['transaction']>[0]>[0],
  actorId: string,
  action: string,
  entity: string,
  entityId: string,
  after: unknown
) {
  await tx.insert(auditEvents).values({ actorId, action, entity, entityId, after });
}

export function registerOrderRoutes(app: FastifyInstance, db: Database) {
  const authenticate = makeAuthenticate(db);
  const canSell = requireRole('admin', 'manager', 'cashier', 'front_desk');

  app.post('/orders', { preHandler: [authenticate, canSell] }, async (req, reply) => {
    const parsed = createOrderBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_body', details: parsed.error.issues });
    const body = parsed.data;
    const branchId = body.branchId ?? DEFAULT_BRANCH;
    const actor = req.staffUser!;

    const order = await db.transaction(async (tx) => {
      const [branch] = await tx.select().from(branches).where(eq(branches.id, branchId)).limit(1);
      if (!branch) throw new HttpError(400, 'unknown_branch');

      const fiscalYear = getBsFiscalYear();
      const orderNumber = await allocateSequence(tx, branchId, fiscalYear, 'order');
      const id = makeId('ORD');
      const subtotal = body.items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0);

      await tx.insert(orders).values({
        id,
        branchId,
        fiscalYear,
        orderNumber,
        source: body.source ?? 'pos',
        fulfillment: body.fulfillment ?? 'dine_in',
        tableNumber: body.tableNumber,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        notes: body.notes,
        subtotal: money(subtotal),
        total: money(subtotal),
        createdBy: actor.id,
      });
      await tx.insert(orderItems).values(
        body.items.map((i) => ({
          orderId: id,
          menuId: i.menuId,
          name: i.name,
          qty: i.qty,
          unitPrice: money(i.unitPrice),
          lineTotal: money(i.qty * i.unitPrice),
        }))
      );
      await audit(tx, actor.id, 'order.create', 'order', id, { orderNumber, subtotal });

      const [created] = await tx.select().from(orders).where(eq(orders.id, id));
      return created;
    });

    publishChange({
      type: 'order.created',
      at: new Date().toISOString(),
      payload: { id: order.id, orderNumber: order.orderNumber, status: order.status },
    });
    return reply.code(201).send({ order });
  });

  app.post('/orders/:id/pay', { preHandler: [authenticate, canSell] }, async (req, reply) => {
    const params = z.object({ id: z.string().min(1).max(80) }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_id' });
    const parsed = payOrderBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_body', details: parsed.error.issues });
    const body = parsed.data;
    const orderId = params.data.id;
    const actor = req.staffUser!;

    const result = await db.transaction(async (tx) => {
      // Idempotency: a retry of the same client op returns the original invoice.
      if (body.clientOpId) {
        const [existing] = await tx
          .select()
          .from(invoices)
          .where(eq(invoices.clientOpId, body.clientOpId))
          .limit(1);
        if (existing) return { invoice: existing, replayed: true };
      }

      // Row lock serializes concurrent settlements of the same order.
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).limit(1).for('update');
      if (!order) throw new HttpError(404, 'order_not_found');
      if (order.paymentStatus === 'paid') throw new HttpError(409, 'already_paid');

      const seq = await allocateSequence(tx, order.branchId, order.fiscalYear, 'invoice');
      const invoiceNo = buildFiscalInvoiceNo(body.invoicePrefix ?? 'INV', order.fiscalYear, seq);
      const subtotal = Number(order.subtotal);
      const discount = Math.min(body.discount ?? 0, subtotal);
      const taxable = subtotal - discount;
      const tax = Math.round(taxable * (body.taxRate ?? 0.13) * 100) / 100;
      const total = Math.round((taxable + tax) * 100) / 100;

      const paid = Math.round(body.payments.reduce((s, p) => s + p.amount, 0) * 100) / 100;
      if (paid + 0.005 < total) throw new HttpError(400, 'insufficient_payment');

      const invoiceId = makeId('INV');
      await tx.insert(invoices).values({
        id: invoiceId,
        fiscalInvoiceNo: invoiceNo,
        orderId,
        branchId: order.branchId,
        fiscalYear: order.fiscalYear,
        seq,
        subtotal: money(subtotal),
        discount: money(discount),
        tax: money(tax),
        total: money(total),
        issuedBy: actor.id,
        clientOpId: body.clientOpId,
      });
      await tx.insert(payments).values(
        body.payments.map((p) => ({
          id: makeId('PAY'),
          orderId,
          invoiceId,
          method: p.method,
          amount: money(p.amount),
          reference: p.reference,
        }))
      );
      await tx
        .update(orders)
        .set({
          paymentStatus: 'paid',
          discount: money(discount),
          tax: money(tax),
          total: money(total),
          updatedAt: new Date(),
        })
        .where(eq(orders.id, orderId));
      await audit(tx, actor.id, 'order.pay', 'order', orderId, { invoiceNo, total });

      const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId));
      await enqueueCbmsJob(tx, invoice, order);
      return { invoice, replayed: false };
    });

    if (!result.replayed) {
      publishChange({
        type: 'order.paid',
        at: new Date().toISOString(),
        payload: { id: result.invoice.orderId, fiscalInvoiceNo: result.invoice.fiscalInvoiceNo },
      });
    }
    return result;
  });

  app.get('/orders', { preHandler: [authenticate] }, async (req) => {
    const limitParam = z.object({ limit: z.coerce.number().int().min(1).max(200).optional() }).safeParse(req.query);
    const limitValue = limitParam.success ? (limitParam.data.limit ?? 50) : 50;
    const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(limitValue);
    return { orders: rows };
  });

  app.get('/orders/:id', { preHandler: [authenticate] }, async (req, reply) => {
    const params = z.object({ id: z.string().min(1).max(80) }).safeParse(req.params);
    if (!params.success) return reply.code(400).send({ error: 'invalid_id' });
    const [order] = await db.select().from(orders).where(eq(orders.id, params.data.id)).limit(1);
    if (!order) return reply.code(404).send({ error: 'order_not_found' });
    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const invoiceRows = await db.select().from(invoices).where(eq(invoices.orderId, order.id));
    return { order, items, invoices: invoiceRows };
  });
}
