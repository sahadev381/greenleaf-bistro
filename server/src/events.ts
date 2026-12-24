import { EventEmitter } from 'node:events';
import type { FastifyInstance } from 'fastify';
import { makeAuthenticate } from './auth/middleware';
import type { Database } from './db';

export interface ChangeEvent {
  type: 'order.created' | 'order.paid';
  at: string;
  payload: Record<string, unknown>;
}

export const changes = new EventEmitter();
changes.setMaxListeners(100);

export function publishChange(event: ChangeEvent): void {
  changes.emit('change', event);
}

/** Server-Sent Events change feed for multi-terminal sync. */
export function registerChangeFeed(app: FastifyInstance, db: Database): void {
  app.get('/events', { preHandler: [makeAuthenticate(db)] }, async (req, reply) => {
    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': process.env.CORS_ORIGIN ?? '*',
    });
    reply.raw.write(': connected\n\n');

    const onEvent = (event: ChangeEvent) => {
      reply.raw.write(`event: change\ndata: ${JSON.stringify(event)}\n\n`);
    };
    const heartbeat = setInterval(() => reply.raw.write(': ping\n\n'), 15_000);

    changes.on('change', onEvent);
    req.raw.on('close', () => {
      clearInterval(heartbeat);
      changes.off('change', onEvent);
    });
  });
}
