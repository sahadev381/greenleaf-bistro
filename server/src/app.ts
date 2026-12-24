import cors from '@fastify/cors';
import staticPlugin from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { Database } from './db';
import { HttpError } from './errors';
import { registerChangeFeed } from './events';
import { resolveCbmsTransport } from './cbms/vendorTransport';
import { processCbmsQueue, reopenFailedCbmsJobs, type CbmsTransport } from './cbms/worker';
import { registerAuthRoutes } from './routes/auth';
import { registerCbmsRoutes } from './routes/cbms';
import { registerKycRoutes } from './routes/kyc';
import { registerOrderRoutes } from './routes/orders';
import { registerOverviewRoute } from './routes/overview';
import { registerSubmitOrderRoute } from './routes/submitOrder';

export function buildApp(
  db: Database,
  options: { cbmsTransport?: CbmsTransport; cbmsTimer?: boolean } = {}
): FastifyInstance {
  const app = Fastify({ logger: false });
  const transport = options.cbmsTransport ?? resolveCbmsTransport();

  void app.register(cors, { origin: true });

  app.get('/health', async () => ({ ok: true, service: 'greenleaf-api' }));

  // Serve the built React frontend when dist/ exists (single-service deploys).
  const staticDir = process.env.STATIC_DIR
    ? path.resolve(process.env.STATIC_DIR)
    : path.resolve(process.cwd(), 'dist');
  if (existsSync(staticDir)) {
    void app.register(staticPlugin, { root: staticDir, prefix: '/' });
    // SPA fallback: unknown non-asset GET routes return index.html.
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.raw.url?.includes('.')) {
        return reply.type('text/html').sendFile('index.html');
      }
      return reply.code(404).send({ error: 'not_found' });
    });
  }

  registerAuthRoutes(app, db);
  registerOrderRoutes(app, db);
  registerSubmitOrderRoute(app, db);
  registerChangeFeed(app, db);
  registerCbmsRoutes(app, db, transport);
  registerKycRoutes(app, db);
  registerOverviewRoute(app, db);

  // Periodic CBMS queue drain (staging transport by default).
  let timer: ReturnType<typeof setInterval> | undefined;
  if (options.cbmsTimer !== false) {
    timer = setInterval(() => {
      void (async () => {
        await reopenFailedCbmsJobs(db);
        await processCbmsQueue(db, transport);
      })().catch((err) => console.error('CBMS worker error:', err));
    }, 60_000);
    timer.unref?.();
    app.addHook('onClose', async () => {
      if (timer) clearInterval(timer);
    });
  }

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof HttpError) {
      return reply.code(error.statusCode).send({ error: error.code, message: error.message });
    }
    const status = (error as { statusCode?: number }).statusCode ?? 500;
    if (status >= 500) console.error(error);
    return reply.code(status).send({ error: status >= 500 ? 'internal_error' : 'bad_request' });
  });

  return app;
}
