import { type ExecutionContext, Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { policyOf, type RateLimitPolicy } from './rate-limit';

const isNotPolicy = (policy: RateLimitPolicy) => (context: ExecutionContext) =>
  policyOf(context) !== policy;

/**
 * In-memory storage: correct for a single replica, per-replica for N replicas (effective limit = N × max).
 * Multi-replica deployments plug in a Redis ThrottlerStorage here — no other code changes (ADR-0011).
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.rateLimit.windowMs,
            limit: config.rateLimit.defaultMax,
            skipIf: isNotPolicy('default'),
          },
          {
            name: 'search',
            ttl: config.rateLimit.windowMs,
            limit: config.rateLimit.searchMax,
            skipIf: isNotPolicy('search'),
          },
        ],
      }),
    }),
  ],
  exports: [ThrottlerModule],
})
export class RateLimitModule {}
