import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { hashPassword } from '../src/auth/passwords';
import { staff } from '../src/db/schema';
import { login, resetDb, setupTestDb } from './helpers';

let ctx: Awaited<ReturnType<typeof setupTestDb>>;

beforeAll(async () => {
  ctx = await setupTestDb();
});

afterAll(async () => {
  await ctx.app.close();
  await ctx.pool.end();
});

beforeEach(async () => {
  await resetDb(ctx.db);
});

describe('auth', () => {
  it('logs in with username and returns a bearer token', async () => {
    const token = await login(ctx.app, 'admin', 'adminPass123');
    expect(token.length).toBeGreaterThan(32);

    const me = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(200);
    expect(me.json().user).toMatchObject({ username: 'admin', role: 'admin' });
  });

  it('rejects a wrong password', async () => {
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { username: 'admin', password: 'wrong' },
    });
    expect(res.statusCode).toBe(401);
  });

  it('rejects missing or invalid tokens', async () => {
    expect((await ctx.app.inject({ method: 'GET', url: '/auth/me' })).statusCode).toBe(401);
    const bad = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: 'Bearer nope' },
    });
    expect(bad.statusCode).toBe(401);
  });

  it('invalidates the token on logout', async () => {
    const token = await login(ctx.app, 'cashier', 'cashierPass123');
    const out = await ctx.app.inject({
      method: 'POST',
      url: '/auth/logout',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(out.statusCode).toBe(204);
    const me = await ctx.app.inject({
      method: 'GET',
      url: '/auth/me',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(me.statusCode).toBe(401);
  });

  it('enforces RBAC on money endpoints', async () => {
    const creds = await hashPassword('kitchenPass123');
    await ctx.db.insert(staff).values({
      username: 'kitchen1',
      email: 'kitchen@test.local',
      displayName: 'Kitchen',
      role: 'kitchen',
      passwordSalt: creds.salt,
      passwordHash: creds.hash,
    });
    const kitchenToken = await login(ctx.app, 'kitchen1', 'kitchenPass123');
    const res = await ctx.app.inject({
      method: 'POST',
      url: '/orders',
      headers: { authorization: `Bearer ${kitchenToken}` },
      payload: { items: [{ name: 'Momo', qty: 1, unitPrice: 100 }] },
    });
    expect(res.statusCode).toBe(403);
  });
});
