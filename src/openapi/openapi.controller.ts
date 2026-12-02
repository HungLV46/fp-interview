import { Controller, Get, Inject, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../modules/auth/http/public.decorator';
import { type OpenApiDocument } from './openapi.document';
import { OPENAPI_DOCUMENT } from './openapi.tokens';

@Public()
@SkipThrottle()
@Controller({ version: VERSION_NEUTRAL })
export class OpenApiController {
  constructor(@Inject(OPENAPI_DOCUMENT) private readonly document: OpenApiDocument) {}

  @Get('openapi.json')
  spec(): OpenApiDocument {
    return this.document;
  }
}
