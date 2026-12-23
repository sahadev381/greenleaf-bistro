import { createHash, randomBytes } from 'node:crypto';

/** Opaque bearer token handed to the client; only its hash is stored server-side. */
export function newSessionToken(): string {
  return randomBytes(32).toString('hex');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
