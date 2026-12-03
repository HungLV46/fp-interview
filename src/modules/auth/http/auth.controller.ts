import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ZodValidationPipe } from '../../../common/validation/zod-validation.pipe';
import { MockIdentityProvider } from '../infrastructure/mock-identity-provider';
import { type LoginRequest, type LoginResponse, loginRequestSchema } from './auth.schemas';
import { Public } from './public.decorator';

/** Only mounted when AUTH_MOCK_LOGIN_ENABLED=true. Rate limited like any other route (brute force). */
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly identityProvider: MockIdentityProvider) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body(new ZodValidationPipe(loginRequestSchema)) body: LoginRequest,
  ): Promise<LoginResponse> {
    return this.identityProvider.login(body.email, body.password);
  }
}
