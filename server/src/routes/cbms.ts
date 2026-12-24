import { desc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../db';
import { cbmsJobs } from '../db/schema';
import { makeAuthenticate, requireRole } from '../auth/middleware';
import { processCbmsQueue, reopenFailedCbmsJobs, type CbmsTransport } from '../cbms/worker';

export function registerCbmsRoutes(
  app: FastifyInstance,
  db: Database,
  transport: CbmsTransport
): void {
  const authenticate = makeAuthenticate(db);
  const canManage = requireRole('admin', 'manager');

  app.get('/cbms/jobs', { preHandler: [authenticate] }, async (req) => {
    const q = req.query as { limit?: string } | undefined;
    const limit = Math.min(200, Math.max(1, Number(q?.limit ?? 100)));
    const jobs = await db.select().from(cbmsJobs).orderBy(desc(cbmsJobs.createdAt)).limit(limit);
    return { jobs, transport: transport.name };
  });

  /** Manual drain of the staging queue; a scheduled timer also runs this in production. */
  app.post('/cbms/process', { preHandler: [authenticate, canManage] }, async () => {
    const reopened = await reopenFailedCbmsJobs(db);
    const result = await processCbmsQueue(db, transport);
    return { reopened, ...result, transport: transport.name };
  });

  app.get('/cbms/jobs/:invoiceId', { preHandler: [authenticate] }, async (req, reply) => {
    const params = req.params as { invoiceId: string };
    const [job] = await db
      .select()
      .from(cbmsJobs)
      .where(eq(cbmsJobs.invoiceId, params.invoiceId))
      .limit(1);
    if (!job) return reply.code(404).send({ error: 'job_not_found' });
    return { job };
  });
}
