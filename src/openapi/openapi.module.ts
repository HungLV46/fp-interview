import { Module } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { OpenApiController } from './openapi.controller';
import { buildOpenApiDocument } from './openapi.document';
import { OPENAPI_DOCUMENT } from './openapi.tokens';

@Module({
  controllers: [OpenApiController],
  providers: [
    {
      provide: OPENAPI_DOCUMENT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => buildOpenApiDocument(config),
    },
  ],
  exports: [OPENAPI_DOCUMENT],
})
export class OpenApiModule {}
