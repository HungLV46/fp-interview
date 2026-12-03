import { Controller, Get, Header, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { Public } from '../../modules/auth/http/public.decorator';
import { Metrics } from './metrics';

/**
 * Scraped by Prometheus inside the cluster. In production this must not be reachable from the
 * internet: block it at the ingress or serve it on a separate internal port (see production-readiness.md).
 */
@Public()
@SkipThrottle()
@Controller({ path: 'metrics', version: VERSION_NEUTRAL })
export class MetricsController {
  constructor(private readonly metrics: Metrics) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  async scrape(@Res({ passthrough: true }) reply: FastifyReply): Promise<string> {
    void reply.type(this.metrics.registry.contentType);
    return this.metrics.registry.metrics();
  }
}
