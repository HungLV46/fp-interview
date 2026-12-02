import { Injectable, type OnModuleInit } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';
import type { FastifyInstance } from 'fastify';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { REQUEST_ID_HEADER } from '../../common/http/request-id';
import { Metrics } from './metrics';

/**
 * Raw Fastify hooks rather than a Nest interceptor: interceptors do not see requests rejected by
 * guards (401/429) or unknown routes (404), which are exactly the ones worth observing.
 */
@Injectable()
export class HttpObservability implements OnModuleInit {
  constructor(
    private readonly adapterHost: HttpAdapterHost,
    private readonly metrics: Metrics,
    @InjectPinoLogger('http') private readonly logger: PinoLogger,
  ) {}

  onModuleInit(): void {
    const fastify = this.adapterHost.httpAdapter.getInstance<FastifyInstance>();

    fastify.addHook('onSend', async (request, reply) => {
      reply.header(REQUEST_ID_HEADER, request.id);
    });

    fastify.addHook('onResponse', async (request, reply) => {
      // Unmatched routes collapse into one label value to keep metric cardinality bounded.
      const route = request.routeOptions.url ?? 'unmatched';
      const durationMs = reply.elapsedTime;

      this.metrics.httpRequestDuration.observe(
        { method: request.method, route, status_code: String(reply.statusCode) },
        durationMs / 1000,
      );
      this.logger.info(
        {
          reqId: request.id,
          method: request.method,
          route,
          statusCode: reply.statusCode,
          durationMs: Math.round(durationMs * 100) / 100,
          userId: request.user?.id,
        },
        'request completed',
      );
    });
  }
}
