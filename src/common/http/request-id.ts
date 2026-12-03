import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export const REQUEST_ID_HEADER = 'x-request-id';

const SAFE_REQUEST_ID = /^[\w.-]{1,128}$/;

/**
 * Honors an upstream request id (load balancer, gateway, client) so logs correlate across hops,
 * but only if it is short and log-safe; otherwise generates a new one.
 */
export function resolveRequestId(incoming: string | string[] | undefined): string {
  const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
  return candidate !== undefined && SAFE_REQUEST_ID.test(candidate) ? candidate : randomUUID();
}

/** Fastify `genReqId`. Also stamps the raw request so pino-http reuses the same id. */
export function genReqId(raw: IncomingMessage): string {
  const id = resolveRequestId(raw.headers[REQUEST_ID_HEADER]);
  (raw as IncomingMessage & { id?: string }).id = id;
  return id;
}
