import { and, desc, eq, isNull, lt } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { makeAuthenticate, requireRole } from '../auth/middleware';
import type { Database } from '../db';
import { guestKyc, kycAccessLog } from '../db/schema';
import { decryptJson, encryptJson } from '../utils/crypto';

export interface KycSensitiveFields {
  documentType: string;
  documentNumber: string;
  nationality: string;
  address: string;
  phone: string;
}

const createKycBody = z.object({
  id: z.string().min(3).max(80),
  branchId: z.string().max(32).optional(),
  reservationId: z.string().max(80).optional(),
  guestName: z.string().trim().min(1).max(120),
  documentType: z.enum(['citizenship', 'passport', 'voter_id', 'driving_license']),
  documentNumber: z.string().trim().min(3).max(64),
  nationality: z.string().trim().min(2).max(60).default('Nepali'),
  address: z.string().trim().max(240).default(''),
  phone: z.string().trim().max(32).default(''),
  reason: z.string().trim().max(240).optional(),
});

export function getRetentionYears(): number {
  const years = Number(process.env.KYC_RETENTION_YEARS ?? 3);
  return Math.min(10, Math.max(1, Number.isFinite(years) ? years : 3));
}

export function getRetentionCutoff(now = new Date()): Date {
  const cutoff = new Date(now);
  cutoff.setFullYear(cutoff.getFullYear() - getRetentionYears());
  return cutoff;
}

export function registerKycRoutes(app: FastifyInstance, db: Database): void {
  const authenticate = makeAuthenticate(db);
  const canAccess = requireRole('admin', 'front_desk');
  const canDelete = requireRole('admin');

  app.post('/kyc', { preHandler: [authenticate, canAccess] }, async (req, reply) => {
    const parsed = createKycBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_body', details: parsed.error.issues });
    const body = parsed.data;
    const actor = req.staffUser!;
    const now = new Date();
    const expiresAt = new Date(now);
    expiresAt.setFullYear(expiresAt.getFullYear() + getRetentionYears());

    const sensitive: KycSensitiveFields = {
      documentType: body.documentType,
      documentNumber: body.documentNumber,
      nationality: body.nationality,
      address: body.address,
      phone: body.phone,
    };

    await db.insert(guestKyc).values({
      id: body.id,
      branchId: body.branchId ?? 'BR_MAIN',
      reservationId: body.reservationId,
      guestName: body.guestName,
      encryptedPayload: encryptJson(sensitive),
      createdBy: actor.id,
      expiresAt,
    });
    await db.insert(kycAccessLog).values({
      actorId: actor.id,
      action: 'create',
      recordId: body.id,
      reason: body.reason ?? 'Guest check-in KYC',
    });
    return reply.code(201).send({ id: body.id, expiresAt: expiresAt.toISOString() });
  });

  app.get('/kyc', { preHandler: [authenticate, canAccess] }, async (req) => {
    const query = req.query as { reason?: string } | undefined;
    const actor = req.staffUser!;
    const rows = await db
      .select()
      .from(guestKyc)
      .where(isNull(guestKyc.deletedAt))
      .orderBy(desc(guestKyc.createdAt))
      .limit(250);

    // Every KYC read is audited (who, when, why).
    await db.insert(kycAccessLog).values({
      actorId: actor.id,
      action: 'list',
      reason: query?.reason ?? 'Front desk lookup',
    });

    return {
      records: rows.map((r) => ({
        id: r.id,
        branchId: r.branchId,
        reservationId: r.reservationId,
        guestName: r.guestName,
        ...(decryptJson<KycSensitiveFields>(r.encryptedPayload)),
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
      })),
    };
  });

  app.get('/kyc/:id', { preHandler: [authenticate, canAccess] }, async (req, reply) => {
    const params = req.params as { id: string };
    const query = req.query as { reason?: string } | undefined;
    const [row] = await db
      .select()
      .from(guestKyc)
      .where(and(eq(guestKyc.id, params.id), isNull(guestKyc.deletedAt)))
      .limit(1);
    if (!row) return reply.code(404).send({ error: 'not_found' });

    await db.insert(kycAccessLog).values({
      actorId: req.staffUser!.id,
      action: 'read',
      recordId: row.id,
      reason: query?.reason ?? 'Individual KYC lookup',
    });
    return {
      id: row.id,
      guestName: row.guestName,
      ...(decryptJson<KycSensitiveFields>(row.encryptedPayload)),
    };
  });

  app.delete('/kyc/:id', { preHandler: [authenticate, canDelete] }, async (req, reply) => {
    const params = req.params as { id: string };
    const updated = await db
      .update(guestKyc)
      .set({ deletedAt: new Date() })
      .where(eq(guestKyc.id, params.id))
      .returning({ id: guestKyc.id });
    if (!updated.length) return reply.code(404).send({ error: 'not_found' });
    await db.insert(kycAccessLog).values({
      actorId: req.staffUser!.id,
      action: 'delete',
      recordId: params.id,
      reason: 'Admin deletion / retention',
    });
    return reply.code(204).send();
  });

  app.get('/kyc/audit', { preHandler: [authenticate, canDelete] }, async (req) => {
    const q = req.query as { limit?: string } | undefined;
    const limit = Math.min(300, Math.max(1, Number(q?.limit ?? 100)));
    const logs = await db.select().from(kycAccessLog).orderBy(desc(kycAccessLog.createdAt)).limit(limit);
    return { logs };
  });

  /** Purge records whose retention window (createdAt + retention years) has elapsed. */
  app.post('/kyc/purge-expired', { preHandler: [authenticate, canDelete] }, async (req) => {
    const now = new Date();
    const purged = await db
      .update(guestKyc)
      .set({ deletedAt: now })
      .where(and(isNull(guestKyc.deletedAt), lt(guestKyc.expiresAt, now)))
      .returning({ id: guestKyc.id });
    await db.insert(kycAccessLog).values({
      actorId: req.staffUser!.id,
      action: 'purge_expired',
      reason: `Retention purge at ${now.toISOString()} (${getRetentionYears()} years)`,
    });
    return { purged: purged.length, at: now.toISOString(), retentionYears: getRetentionYears() };
  });
}
