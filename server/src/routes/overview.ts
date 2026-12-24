import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../db';
import { cbmsJobs, guestKyc, invoices, orders } from '../db/schema';
import { makeAuthenticate } from '../auth/middleware';

/** Owner/manager KPI snapshot derived from server-authoritative tables. */
export function registerOverviewRoute(app: FastifyInstance, db: Database): void {
  const authenticate = makeAuthenticate(db);

  app.get('/overview', { preHandler: [authenticate] }, async () => {
    const [orderStats] = await db
      .select({
        totalOrders: sql<number>`count(*)::int`,
        paidOrders: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'paid')::int`,
        revenue: sql<string>`coalesce(sum(${orders.total}) filter (where ${orders.paymentStatus} = 'paid'), 0)`,
      })
      .from(orders);

    const [invoiceStats] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(invoices);

    const [cbmsStats] = await db
      .select({
        synced: sql<number>`count(*) filter (where ${cbmsJobs.status} = 'synced')::int`,
        pending: sql<number>`count(*) filter (where ${cbmsJobs.status} != 'synced')::int`,
      })
      .from(cbmsJobs);

    const [kycStats] = await db
      .select({ active: sql<number>`count(*) filter (where ${guestKyc.deletedAt} is null)::int` })
      .from(guestKyc);

    return {
      orders: orderStats,
      invoices: invoiceStats.count,
      cbms: cbmsStats,
      kyc: kycStats.active,
      generatedAt: new Date().toISOString(),
    };
  });
}
