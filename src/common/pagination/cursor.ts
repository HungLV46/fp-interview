import { createHash } from 'node:crypto';
import { type z } from 'zod';
import { ValidationError } from '../errors/domain-errors';

/**
 * Opaque keyset cursors: base64url(JSON). Clients must treat them as opaque strings.
 *
 * Not signed on purpose: a tampered cursor can only move the caller to another position in a
 * result set they are already allowed to read, and the payload is schema-validated on decode.
 * Each cursor embeds a fingerprint of the query it belongs to, so it cannot be replayed against
 * a different query or sort order.
 */
export function encodeCursor(payload: unknown): string {
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

const invalidCursor = () =>
  new ValidationError([{ path: 'cursor', message: 'Invalid or expired cursor' }]);

export function decodeCursor<TSchema extends z.ZodType>(
  cursor: string,
  schema: TSchema,
): z.output<TSchema> {
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
  } catch {
    throw invalidCursor();
  }
  const result = schema.safeParse(json);
  if (!result.success) throw invalidCursor();
  return result.data;
}

/** Short, stable hash of everything that defines a result set (normalized query, filters, sort). */
export function queryFingerprint(parts: readonly unknown[]): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('base64url').slice(0, 16);
}

export function assertCursorMatches(actual: string, expected: string): void {
  if (actual !== expected) throw invalidCursor();
}
