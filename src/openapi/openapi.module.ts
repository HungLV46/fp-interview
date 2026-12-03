import { Controller, Get, Inject, Module, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { APP_CONFIG, type AppConfig } from '../config/app-config';
import { Public } from '../modules/auth/http/public.decorator';
import { buildOpenApiDocument, type OpenApiDocument } from './openapi.document';

export const OPENAPI_DOCUMENT = Symbol('OPENAPI_DOCUMENT');

@Public()
@SkipThrottle()
@Controller({ version: VERSION_NEUTRAL })
class OpenApiController {
  constructor(@Inject(OPENAPI_DOCUMENT) private readonly document: OpenApiDocument) {}

  @Get('openapi.json')
  spec(): OpenApiDocument {
    return this.document;
  }
}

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
