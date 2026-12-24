import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { makeAuthenticate, requireRole } from '../auth/middleware';
import { enqueueCbmsJob } from '../cbms/worker';
import type { Database } from '../db';
import { auditEvents, branches, invoices, orderItems, orders, payments } from '../db/schema';
import { HttpError } from '../errors';
import { publishChange } from '../events';
import { allocateSequence } from '../sequences';
import { adToBsMonth, buildFiscalInvoiceNo, getBsFiscalYear } from '../utils/fiscal';

/** Server-authoritative POS order + fiscal invoice settlement in one transaction. */
const submitBody = z.object({
  branchId: z.string().max(32).optional(),
  source: z.enum(['pos', 'table_qr', 'online', 'phone', 'room_service']).default('pos'),
  fulfillment: z.enum(['dine_in', 'takeaway', 'delivery', 'room_service']).default('dine_in'),
  tableNumber: z.number().int().min(1).max(500).optional(),
  customerName: z.string().max(120).optional(),
  customerPhone: z.string().max(32).optional(),
  customerPan: z.string().max(20).optional(),
  notes: z.string().max(500).optional(),
  items: z
    .array(
      z.object({
        sku: z.string().max(40).optional(),
        name: z.string().trim().min(1).max(120),
        station: z.string().max(40).optional(),
        price: z.number().min(0).max(10_000_000),
        unitCost: z.number().min(0).optional(),
        qty: z.number().int().min(1).max(500),
        modifiers: z.array(z.unknown()).max(20).optional(),
      })
    )
    .min(1)
    .max(60),
  discount: z.number().min(0).max(10_000_000).default(0),
  tip: z.number().min(0).max(1_000_000).default(0),
  taxRate: z.number().min(0).max(0.5).default(0.13),
  taxRegMode: z.enum(['pan', 'vat']).default('vat'),
  taxInclusive: z.boolean().default(true),
  serviceChargeEnabled: z.boolean().default(false),
  serviceChargeRate: z.number().min(0).max(0.2).default(0),
  markPaid: z.boolean().default(false),
  paymentMethod: z.string().max(24).optional(),
  /** When markPaid is true, at least one payment covering the total is required. */
  payments: z
    .array(
      z.object({
        method: z.enum(['cash', 'card', 'digital', 'fonepay', 'esewa', 'khalti', 'bank', 'online']),
        amount: z.number().min(0),
        reference: z.string().max(120).optional(),
      })
    )
    .max(6)
    .optional(),
  invoicePrefix: z.string().max(12).optional(),
  clientOpId: z.string().min(8).max(80).optional(),
});

function money(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36).toUpperCase()}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function computeOrderTotals(body: z.infer<typeof submitBody>) {
  const tip = Number(body.tip ?? 0);
  const subtotal = body.items.reduce((s, i) => s + i.price * i.qty, 0);
  const discount = Math.min(subtotal, Number(body.discount ?? 0));
  const serviceCharge =
    body.serviceChargeEnabled && body.serviceChargeRate > 0
      ? Math.round((subtotal - discount) * body.serviceChargeRate * 100) / 100
      : 0;
  const grossBase = subtotal - discount + serviceCharge;

  if (body.taxRegMode === 'pan' || body.taxRate <= 0) {
    return {
      subtotal: money(subtotal),
      discount: money(discount),
      serviceCharge: money(serviceCharge),
      taxableAmount: '0.00',
      exemptAmount: money(grossBase),
      tax: '0.00',
      total: money(grossBase + tip),
    };
  }
  if (body.taxInclusive) {
    const taxableAmount = Math.round((grossBase * 100) / (100 + body.taxRate * 100) * 100) / 100;
    const tax = Math.round((grossBase - taxableAmount) * 100) / 100;
    return {
      subtotal: money(subtotal),
      discount: money(discount),
      serviceCharge: money(serviceCharge),
      taxableAmount: money(taxableAmount),
      exemptAmount: '0.00',
      tax: money(tax),
      total: money(grossBase + tip),
    };
  }
  const tax = Math.round(grossBase * body.taxRate * 100) / 100;
  return {
    subtotal: money(subtotal),
    discount: money(discount),
    serviceCharge: money(serviceCharge),
    taxableAmount: money(grossBase),
    exemptAmount: '0.00',
    tax: money(tax),
    total: money(grossBase + tax + tip),
  };
}

export function registerSubmitOrderRoute(app: FastifyInstance, db: Database): void {
  const authenticate = makeAuthenticate(db);
  const canSell = requireRole('admin', 'manager', 'cashier', 'front_desk');

  app.post('/orders/submit', { preHandler: [authenticate, canSell] }, async (req, reply) => {
    const parsed = submitBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_body', details: parsed.error.issues });
    const body = parsed.data;
    const actor = req.staffUser!;
    const branchId = body.branchId ?? 'BR_MAIN';
    const totals = computeOrderTotals(body);
    const total = Number(totals.total);

    if (body.markPaid) {
      const paid = (body.payments ?? []).reduce((s, p) => s + p.amount, 0);
      if (paid + 0.005 < total) {
        return reply.code(400).send({ error: 'insufficient_payment', required: total, paid });
      }
    }

    const result = await db.transaction(async (tx) => {
      // Idempotency: replay the same submitted order instead of double-billing.
      if (body.clientOpId) {
        const [existing] = await tx
          .select()
          .from(orders)
          .where(eq(orders.clientOpId, body.clientOpId))
          .limit(1);
        if (existing) return { order: existing, fiscalInvoiceNo: null, replayed: true };
      }

      const [branch] = await tx.select().from(branches).where(eq(branches.id, branchId)).limit(1);
      if (!branch) throw new HttpError(400, 'unknown_branch');

      // All numbers are allocated inside this transaction — never from client state.
      const fiscalYear = getBsFiscalYear();
      const orderNumber = await allocateSequence(tx, branchId, fiscalYear, 'order');
      const orderId = makeId('ORD');
      const invoiceSeq = body.markPaid ? await allocateSequence(tx, branchId, fiscalYear, 'invoice') : null;
      const invoiceNo = invoiceSeq ? buildFiscalInvoiceNo(body.invoicePrefix ?? 'INV', fiscalYear, invoiceSeq) : null;

      const bs = adToBsMonth(new Date());
      const detail = {
        ...body,
        ...totals,
        fiscalYear,
        bsDate: `${bs.year}-${String(bs.month).padStart(2, '0')}-${String(bs.day).padStart(2, '0')}`,
      };
      await tx.insert(orders).values({
        id: orderId,
        clientOpId: body.clientOpId,
        branchId,
        fiscalYear,
        orderNumber,
        status: 'new',
        source: body.source,
        fulfillment: body.fulfillment,
        tableNumber: body.tableNumber,
        customerName: body.customerName,
        customerPhone: body.customerPhone,
        notes: body.notes,
        subtotal: totals.subtotal,
        discount: totals.discount,
        tax: totals.tax,
        total: totals.total,
        paymentStatus: body.markPaid ? 'paid' : 'unpaid',
        createdBy: actor.id,
        detail,
      });
      await tx.insert(orderItems).values(
        body.items.map((i) => ({
          orderId,
          menuId: i.sku,
          name: i.name,
          qty: i.qty,
          unitPrice: money(i.price),
          lineTotal: money(i.price * i.qty),
        }))
      );

      let invoice: typeof invoices.$inferSelect | undefined;
      if (invoiceSeq && invoiceNo) {
        const invoiceId = makeId('INV');
        await tx.insert(invoices).values({
          id: invoiceId,
          fiscalInvoiceNo: invoiceNo,
          orderId,
          branchId,
          fiscalYear,
          seq: invoiceSeq,
          subtotal: totals.subtotal,
          discount: totals.discount,
          tax: totals.tax,
          total: totals.total,
          issuedBy: actor.id,
          clientOpId: body.clientOpId,
        });
        await tx.insert(payments).values(
          (body.payments ?? []).map((p) => ({
            id: makeId('PAY'),
            orderId,
            invoiceId,
            method: p.method,
            amount: money(p.amount),
            reference: p.reference,
          }))
        );
        [invoice] = await tx.select().from(invoices).where(eq(invoices.id, invoiceId));
        const [orderRow] = await tx.select().from(orders).where(eq(orders.id, orderId));
        await enqueueCbmsJob(tx, invoice, orderRow);
      }

      await tx.insert(auditEvents).values({
        actorId: actor.id,
        action: 'order.submit',
        entity: 'order',
        entityId: orderId,
        after: { orderNumber, invoiceNo, total: totals.total },
      });

      const [created] = await tx.select().from(orders).where(eq(orders.id, orderId));
      return { order: created, fiscalInvoiceNo: invoiceNo, replayed: false };
    });

    publishChange({
      type: result.fiscalInvoiceNo ? 'order.paid' : 'order.created',
      at: new Date().toISOString(),
      payload: { id: result.order.id, orderNumber: result.order.orderNumber, fiscalInvoiceNo: result.fiscalInvoiceNo },
    });

    return reply.code(result.replayed ? 200 : 201).send(result);
  });
}
