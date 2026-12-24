import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import type { Database } from './db';
import { HttpError } from './errors';
import { registerChangeFeed } from './events';
import { registerAuthRoutes } from './routes/auth';
import { registerOrderRoutes } from './routes/orders';

export function buildApp(db: Database): FastifyInstance {
  const app = Fastify({ logger: false });

  void app.register(cors, { origin: true });

  app.get('/health', async () => ({ ok: true, service: 'greenleaf-api' }));

  registerAuthRoutes(app, db);
  registerOrderRoutes(app, db);
  registerChangeFeed(app, db);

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
