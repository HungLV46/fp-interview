import { UnauthenticatedError } from '../../../common/errors/domain-errors';

/** Far above any real JWT; bounds the work (hashing, base64) an attacker can force per request. */
const MAX_TOKEN_LENGTH = 4096;
/**
 * RFC 6750 b64token, relaxed: the challenge mock base64-encodes *each* JWT segment with padding,
 * so '=' can appear mid-token. Still rejects whitespace, quotes and control characters.
 */
const TOKEN_SYNTAX = /^[\w.~+/=-]+$/;

/** Parses `Authorization: Bearer <token>` (scheme is case-insensitive per RFC 7235). */
export function extractBearerToken(header: string | undefined): string {
  if (header === undefined || header.trim() === '') throw new UnauthenticatedError('missing_token');

  const [scheme, token, ...rest] = header.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== 'bearer') throw new UnauthenticatedError('invalid_scheme');
  if (
    token === undefined ||
    rest.length > 0 ||
    token.length > MAX_TOKEN_LENGTH ||
    !TOKEN_SYNTAX.test(token)
  ) {
    throw new UnauthenticatedError('invalid_token');
  }
  return token;
}
