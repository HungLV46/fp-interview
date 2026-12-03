import { UnauthenticatedError } from '../../../common/errors/domain-errors';
import type { LoginResponse } from '../http/auth.schemas';
import { login } from './vendor/mock-auth';

/** Mock token lifetime, mirrored from the vendored generator (Date.now() + 3600000). */
const MOCK_TOKEN_TTL_MS = 3_600_000;

/**
 * Dev/demo only: lets reviewers obtain a token. In production, tokens are issued by the IdP
 * and this API never sees passwords (ADR-0007). Disabled unless AUTH_MOCK_LOGIN_ENABLED=true.
 */
export class MockIdentityProvider {
  constructor(private readonly now: () => number = Date.now) {}

  async login(email: string, password: string): Promise<LoginResponse> {
    const issuedAt = this.now();
    try {
      const { token, user } = await login(email, password);
      return {
        accessToken: token,
        tokenType: 'Bearer',
        expiresAt: new Date(issuedAt + MOCK_TOKEN_TTL_MS).toISOString(),
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          membershipType: user.membershipType,
        },
      };
    } catch {
      throw new UnauthenticatedError('invalid_credentials');
    }
  }
}
