import { and, asc, eq, lte } from 'drizzle-orm';
import type { Database } from '../db';
import { cbmsJobs, invoices, orders } from '../db/schema';
import { publishChange } from '../events';
import { adToBsMonth } from '../utils/fiscal';

export interface CbmsSubmission {
  invoiceNo: string;
  fiscalYear: string;
  bsDate: string;
  buyerPan: string;
  subtotal: number;
  discount: number;
  taxableAmount: number;
  vat: number;
  total: number;
  paymentMethod: string;
  cbmsStatus: 'local_ready' | 'pending' | 'synced';
}

export interface CbmsTransport {
  readonly name: string;
  submit(payload: CbmsSubmission): Promise<void>;
}

/**
 * Staging transport: validates and queues the IRD-formatted payload without
 * contacting live IRD servers. Swap with an authorised CBMS vendor transport
 * (credentials in server env only) when enlistment is complete.
 */
export class StagingCbmsTransport implements CbmsTransport {
  readonly name = 'staging';
  readonly submissions: CbmsSubmission[] = [];

  async submit(payload: CbmsSubmission): Promise<void> {
    if (!payload.invoiceNo || payload.total <= 0) throw new Error('Invalid CBMS payload');
    this.submissions.push(payload);
  }
}

export function buildCbmsPayload(invoice: typeof invoices.$inferSelect, order: typeof orders.$inferSelect): CbmsSubmission {
  const bs = adToBsMonth(order.updatedAt);
  return {
    invoiceNo: invoice.fiscalInvoiceNo,
    fiscalYear: invoice.fiscalYear,
    bsDate: `${bs.year}-${String(bs.month).padStart(2, '0')}-${String(bs.day).padStart(2, '0')}`,
    // Buyer PAN is optional (corporate invoices only); not stored on the order row in Phase 2.
    buyerPan: '',
    subtotal: Number(invoice.subtotal),
    discount: Number(invoice.discount),
    taxableAmount: Number(invoice.subtotal) - Number(invoice.discount),
    vat: Number(invoice.tax),
    total: Number(invoice.total),
    paymentMethod: 'cash',
    cbmsStatus: 'local_ready',
  };
}

/** Enqueue a CBMS job inside the same transaction that issues an invoice. */
export async function enqueueCbmsJob(
  tx: Parameters<Parameters<Database['transaction']>[0]>[0],
  invoice: typeof invoices.$inferSelect,
  order: typeof orders.$inferSelect
): Promise<void> {
  await tx.insert(cbmsJobs).values({
    invoiceId: invoice.id,
    status: 'local_ready',
    payload: buildCbmsPayload(invoice, order),
  });
}

/** Process due jobs with exponential backoff. Returns processed job count. */
export async function processCbmsQueue(
  db: Database,
  transport: CbmsTransport,
  now = new Date()
): Promise<{ processed: number; synced: number; failed: number }> {
  const due = await db
    .select()
    .from(cbmsJobs)
    .where(and(eq(cbmsJobs.status, 'local_ready'), lte(cbmsJobs.nextAttemptAt, now)))
    .orderBy(asc(cbmsJobs.nextAttemptAt))
    .limit(50);

  let synced = 0;
  let failed = 0;
  for (const job of due) {
    const attempts = job.attempts + 1;
    try {
      await transport.submit(job.payload as unknown as CbmsSubmission);
      await db
        .update(cbmsJobs)
        .set({ status: 'synced', attempts, lastError: null, updatedAt: now })
        .where(eq(cbmsJobs.id, job.id));
      synced += 1;
      publishChange({
        type: 'order.paid',
        at: now.toISOString(),
        payload: { cbmsJobId: job.id, status: 'synced' },
      });
    } catch (err) {
      const backoffMs = Math.min(3600_000, 30_000 * 2 ** Math.min(attempts, 6));
      await db
        .update(cbmsJobs)
        .set({
          status: 'failed',
          attempts,
          lastError: err instanceof Error ? err.message : String(err),
          nextAttemptAt: new Date(now.getTime() + backoffMs),
          updatedAt: now,
        })
        .where(eq(cbmsJobs.id, job.id));
      failed += 1;
    }
  }
  return { processed: due.length, synced, failed };
}

/** Failed jobs become eligible for retry after their backoff window. */
export async function reopenFailedCbmsJobs(db: Database, now = new Date()): Promise<number> {
  const reopened = await db
    .update(cbmsJobs)
    .set({ status: 'local_ready', updatedAt: now })
    .where(and(eq(cbmsJobs.status, 'failed'), lte(cbmsJobs.nextAttemptAt, now)))
    .returning({ id: cbmsJobs.id });
  return reopened.length;
}
