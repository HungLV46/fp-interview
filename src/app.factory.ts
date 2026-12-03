import compress from '@fastify/compress';
import helmet from '@fastify/helmet';
import { VersioningType } from '@nestjs/common';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { apiReference } from '@scalar/nestjs-api-reference';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Logger } from 'nestjs-pino';
import { genReqId, REQUEST_ID_HEADER } from './common/http/request-id';
import type { AppConfig } from './config/app-config';

/** Above typical LB idle timeouts (AWS ALB: 60 s), so the LB, not Node, closes idle connections. */
const KEEP_ALIVE_TIMEOUT_MS = 72_000;

export function createFastifyAdapter(config: AppConfig): FastifyAdapter {
  return new FastifyAdapter({
    bodyLimit: config.server.bodyLimitBytes,
    requestTimeout: config.server.requestTimeoutMs,
    keepAliveTimeout: KEEP_ALIVE_TIMEOUT_MS,
    trustProxy: config.server.trustProxy,
    genReqId,
    return503OnClosing: true,
    routerOptions: { maxParamLength: 100, ignoreTrailingSlash: true },
  });
}

/**
 * Everything applied on top of the Nest module graph. Shared by `main.ts` and the e2e tests,
 * so tests exercise the same plugins, headers and versioning as production.
 */
export async function configureApp(app: NestFastifyApplication, config: AppConfig): Promise<void> {
  app.useLogger(app.get(Logger));
  app.enableVersioning({ type: VersioningType.URI });

  // JSON API: nothing should ever be rendered or framed. /docs overrides CSP for its own page.
  await app.register(helmet, {
    contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] } },
  });
  await app.register(compress, { threshold: 1024, encodings: ['br', 'gzip'] });

  if (config.server.corsOrigins.length > 0) {
    app.enableCors({
      origin: [...config.server.corsOrigins],
      methods: ['GET', 'POST'],
      allowedHeaders: ['Authorization', 'Content-Type', REQUEST_ID_HEADER],
      exposedHeaders: ['ETag', 'Retry-After', REQUEST_ID_HEADER],
      maxAge: 600,
    });
  }

  if (config.docs.enabled) registerDocsUi(app);
}

/** The Scalar UI loads its bundle from a CDN, so only this page gets a relaxed CSP. */
const DOCS_CSP = [
  "default-src 'none'",
  "script-src 'self' https://cdn.jsdelivr.net 'unsafe-inline'",
  "style-src 'self' https://cdn.jsdelivr.net https://fonts.scalar.com 'unsafe-inline'",
  "font-src 'self' https://fonts.scalar.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
].join('; ');

function registerDocsUi(app: NestFastifyApplication): void {
  // Not `withFastify`: that variant writes to the raw socket, bypassing Fastify hooks (security
  // headers, request id). The default variant calls `reply.type().send()`, which FastifyReply implements.
  const render = apiReference({
    url: '/openapi.json',
    pageTitle: 'Facility Search API',
  }) as (request: FastifyRequest, reply: FastifyReply) => void;

  app
    .getHttpAdapter()
    .getInstance()
    .get('/docs', (request, reply) => {
      void reply.header('content-security-policy', DOCS_CSP);
      render(request, reply);
    });
}
