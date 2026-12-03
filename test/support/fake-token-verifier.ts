import { UnauthenticatedError } from '../../src/common/errors/domain-errors';
import type { AuthenticatedUser } from '../../src/modules/auth/domain/authenticated-user';
import { TokenVerifier } from '../../src/modules/auth/domain/token-verifier';

export const TEST_USER: AuthenticatedUser = {
  id: 'user-test',
  email: 'test@example.com',
  membershipType: 'premium',
  expiresAt: Date.now() + 3_600_000,
};

export const TOKENS = {
  valid: 'valid-token',
  expired: 'expired-token',
  invalid: 'invalid-token',
} as const;

/** Deterministic and instant: HTTP tests must not pay the mock's random 100–500 ms delay. */
export class FakeTokenVerifier extends TokenVerifier {
  verify(token: string): Promise<AuthenticatedUser> {
    if (token === TOKENS.valid) return Promise.resolve(TEST_USER);
    if (token === TOKENS.expired) return Promise.reject(new UnauthenticatedError('expired_token'));
    return Promise.reject(new UnauthenticatedError('invalid_token'));
  }
}

export const authorized = { authorization: `Bearer ${TOKENS.valid}` } as const;
