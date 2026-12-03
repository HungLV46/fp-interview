import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { ProblemDetailsFilter } from './common/errors/problem-details.filter';
import { RateLimitGuard } from './common/rate-limit/rate-limit';
import { RateLimitModule } from './common/rate-limit/rate-limit.module';
import type { AppConfig } from './config/app-config';
import { ConfigModule } from './config/config.module';
import { DatabaseModule } from './infrastructure/database/database.module';
import { buildLoggerOptions } from './infrastructure/observability/logging';
import { ObservabilityModule } from './infrastructure/observability/observability.module';
import { AuthModule } from './modules/auth/auth.module';
import { AuthGuard } from './modules/auth/http/auth.guard';
import { FacilitiesModule } from './modules/facilities/facilities.module';
import { HealthModule } from './modules/health/health.module';
import { OpenApiModule } from './openapi/openapi.module';

@Module({})
export class AppModule {
  static register(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.register(config),
        LoggerModule.forRoot(buildLoggerOptions(config)),
        ObservabilityModule,
        DatabaseModule,
        RateLimitModule,
        AuthModule.register(config.auth),
        HealthModule,
        FacilitiesModule,
        ...(config.docs.enabled ? [OpenApiModule] : []),
      ],
      providers: [
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
        // Guard order matters: identify the caller first, then rate limit per caller.
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_GUARD, useClass: RateLimitGuard },
      ],
    };
  }
}
