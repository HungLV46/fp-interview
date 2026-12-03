import type { AuthenticatedUser } from './authenticated-user';

/**
 * Port: turns a bearer token into an authenticated user, or throws `UnauthenticatedError`.
 *
 * Abstract class (not interface) so it doubles as the Nest DI token.
 * Implementations: MockTokenVerifier (challenge mock + exp check), CachingTokenVerifier (decorator).
 */
export abstract class TokenVerifier {
  abstract verify(token: string): Promise<AuthenticatedUser>;
}
