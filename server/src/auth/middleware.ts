import { and, eq, gt } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Database } from '../db';
import { sessions, staff, type StaffRole } from '../db/schema';
import { hashToken } from './sessions';

export interface StaffUser {
  id: string;
  username: string;
  email: string;
  displayName: string;
  role: StaffRole;
}

declare module 'fastify' {
  interface FastifyRequest {
    staffUser?: StaffUser;
  }
}

export const ALL_ROLES: StaffRole[] = ['admin', 'manager', 'cashier', 'kitchen', 'front_desk'];

export function makeAuthenticate(db: Database) {
  return async function authenticate(req: FastifyRequest, reply: FastifyReply) {
    const header = req.headers.authorization ?? '';
    const query = req.query as { token?: unknown } | undefined;
    const queryToken = typeof query?.token === 'string' ? query.token : '';
    // EventSource cannot set Authorization headers, so SSE passes the token as a query param.
    const token = header.startsWith('Bearer ') ? header.slice(7) : queryToken;
    if (!token) return reply.code(401).send({ error: 'unauthorized' });

    const [row] = await db
      .select({
        id: staff.id,
        username: staff.username,
        email: staff.email,
        displayName: staff.displayName,
        role: staff.role,
        active: staff.active,
      })
      .from(sessions)
      .innerJoin(staff, eq(sessions.staffId, staff.id))
      .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);

    if (!row || !row.active) return reply.code(401).send({ error: 'unauthorized' });
    req.staffUser = {
      id: row.id,
      username: row.username,
      email: row.email,
      displayName: row.displayName,
      role: row.role,
    };
  };
}

/** RBAC gate; must run after authenticate. */
export function requireRole(...roles: StaffRole[]) {
  return async function authorize(req: FastifyRequest, reply: FastifyReply) {
    const role = req.staffUser?.role;
    if (!role || !roles.includes(role)) {
      return reply.code(403).send({ error: 'forbidden' });
    }
  };
}
