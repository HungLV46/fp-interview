import type { AuthenticatedUser } from './authenticated-user';

/**
 * Port: turns a bearer token into an authenticated user, or throws `UnauthenticatedError`.
 *
 * Abstract class (not interface) so it doubles as the Nest DI token.
 * Implementations: MockTokenVerifier (challenge mock + exp check), CachingTokenVerifier (decorator).
 * Planned: JwksTokenVerifier (RS256/ES256 against the IdP's JWKS) — see ADR-0007.
 */
export abstract class TokenVerifier {
  abstract verify(token: string): Promise<AuthenticatedUser>;
}
