import { z } from 'zod';
import { UnauthenticatedError } from '../../../common/errors/domain-errors';
import { type AuthenticatedUser, MEMBERSHIP_TYPES } from '../domain/authenticated-user';
import { TokenVerifier } from '../domain/token-verifier';
import { verifyToken } from './vendor/mock-auth';

const mockUserSchema = z.object({
  id: z.string().min(1),
  email: z.string(),
  membershipType: z.enum(MEMBERSHIP_TYPES),
});

/** The mock's payload: `{ user, exp }` with `exp` in epoch **milliseconds**. */
const mockClaimsSchema = z.object({ user: mockUserSchema, exp: z.number().int().positive() });

function readUnverifiedClaims(token: string): z.infer<typeof mockClaimsSchema> | undefined {
  const payload = token.split('.')[1];
  if (payload === undefined) return undefined;
  try {
    const result = mockClaimsSchema.safeParse(
      JSON.parse(Buffer.from(payload, 'base64').toString('utf8')),
    );
    return result.success ? result.data : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Adapter over the challenge's `verifyToken`, closing its gaps:
 * - enforces `exp` (the mock doesn't), and does so *before* the 100–500 ms simulated round-trip;
 * - validates the returned user instead of trusting `any`.
 * Signature verification is impossible with the mock; see ADR-0007 for the JWKS replacement.
 */
export class MockTokenVerifier extends TokenVerifier {
  constructor(
    private readonly verifyMockToken: (token: string) => Promise<unknown> = verifyToken,
    private readonly now: () => number = Date.now,
  ) {
    super();
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    const claims = readUnverifiedClaims(token);
    if (claims === undefined) throw new UnauthenticatedError('invalid_token');
    if (claims.exp <= this.now()) throw new UnauthenticatedError('expired_token');

    let verified: unknown;
    try {
      verified = await this.verifyMockToken(token);
    } catch {
      throw new UnauthenticatedError('invalid_token');
    }
    const user = mockUserSchema.safeParse(verified);
    if (!user.success) throw new UnauthenticatedError('invalid_token');

    return {
      id: user.data.id,
      email: user.data.email,
      membershipType: user.data.membershipType,
      expiresAt: claims.exp,
    };
  }
}
