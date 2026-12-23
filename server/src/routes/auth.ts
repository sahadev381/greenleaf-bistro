import { eq, or } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Database } from '../db';
import { sessions, staff } from '../db/schema';
import { makeAuthenticate } from '../auth/middleware';
import { verifyPassword } from '../auth/passwords';
import { hashToken, newSessionToken } from '../auth/sessions';

const loginBody = z.object({
  username: z.string().trim().min(1).max(120),
  password: z.string().min(1).max(200),
});

export function registerAuthRoutes(app: FastifyInstance, db: Database) {
  const authenticate = makeAuthenticate(db);
  const ttlHours = Number(process.env.SESSION_TTL_HOURS ?? 12);

  app.post('/auth/login', async (req, reply) => {
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: 'invalid_body' });

    const identifier = parsed.data.username.toLowerCase();
    const [account] = await db
      .select()
      .from(staff)
      .where(or(eq(staff.username, identifier), eq(staff.email, identifier)))
      .limit(1);

    if (!account || !account.active) {
      return reply.code(401).send({ error: 'invalid_credentials' });
    }
    const ok = await verifyPassword(parsed.data.password, account.passwordSalt, account.passwordHash);
    if (!ok) return reply.code(401).send({ error: 'invalid_credentials' });

    const token = newSessionToken();
    const expiresAt = new Date(Date.now() + ttlHours * 3600_000);
    await db.insert(sessions).values({ staffId: account.id, tokenHash: hashToken(token), expiresAt });

    return {
      token,
      expiresAt: expiresAt.toISOString(),
      user: {
        id: account.id,
        username: account.username,
        email: account.email,
        displayName: account.displayName,
        role: account.role,
      },
    };
  });

  app.post('/auth/logout', { preHandler: [authenticate] }, async (req, reply) => {
    const header = req.headers.authorization ?? '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
    return reply.code(204).send();
  });

  app.get('/auth/me', { preHandler: [authenticate] }, async (req) => {
    return { user: req.staffUser };
  });
}
