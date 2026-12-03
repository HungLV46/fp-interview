import { Injectable } from '@nestjs/common';
import { collectDefaultMetrics, Counter, Histogram, Registry } from 'prom-client';

/**
 * Prometheus metrics. One registry per app instance (not the global default) so parallel
 * test apps don't collide.
 */
@Injectable()
export class Metrics {
  readonly registry = new Registry();

  /** RED metrics per route template. Buckets are dense under 100 ms, where the latency budget sits. */
  readonly httpRequestDuration = new Histogram({
    name: 'http_request_duration_seconds',
    help: 'HTTP request latency by method, route template and status code',
    labelNames: ['method', 'route', 'status_code'] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.075, 0.1, 0.25, 0.5, 1, 2.5],
    registers: [this.registry],
  });

  readonly authCacheLookups = new Counter({
    name: 'auth_token_cache_lookups_total',
    help: 'Token verification cache lookups by result (hit ratio = hit / total)',
    labelNames: ['result'] as const,
    registers: [this.registry],
  });

  constructor() {
    collectDefaultMetrics({ register: this.registry });
  }
}
