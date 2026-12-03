import { type DynamicModule, Module } from '@nestjs/common';
import type { AppConfig } from '../../config/app-config';
import { Metrics } from '../../infrastructure/observability/metrics';
import { TokenVerifier } from './domain/token-verifier';
import { AuthController } from './http/auth.controller';
import { CachingTokenVerifier } from './infrastructure/caching-token-verifier';
import { MockIdentityProvider } from './infrastructure/mock-identity-provider';
import { MockTokenVerifier } from './infrastructure/mock-token-verifier';

/**
 * Composition root for auth. Adapters are plain classes built by factories, so they stay
 * framework-free and unit-testable; swapping the mock for JWKS is a one-line change here.
 */
@Module({})
export class AuthModule {
  static register(config: AppConfig['auth']): DynamicModule {
    return {
      module: AuthModule,
      controllers: config.mockLoginEnabled ? [AuthController] : [],
      providers: [
        {
          provide: TokenVerifier,
          inject: [Metrics],
          useFactory: (metrics: Metrics) =>
            new CachingTokenVerifier(new MockTokenVerifier(), {
              ttlMs: config.cacheTtlMs,
              maxEntries: config.cacheMaxEntries,
              onLookup: (result) => {
                metrics.authCacheLookups.inc({ result });
              },
            }),
        },
        { provide: MockIdentityProvider, useFactory: () => new MockIdentityProvider() },
      ],
      exports: [TokenVerifier],
    };
  }
}
