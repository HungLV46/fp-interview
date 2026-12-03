import { describe, expect, it } from 'vitest';
import {
  UnauthenticatedError,
  type UnauthenticatedReason,
} from '../../../common/errors/domain-errors';
import { extractBearerToken } from './bearer-token';

function reasonOf(header: string | undefined): UnauthenticatedReason | undefined {
  try {
    extractBearerToken(header);
    return undefined;
  } catch (error) {
    return error instanceof UnauthenticatedError ? error.reason : undefined;
  }
}

describe('extractBearerToken', () => {
  it.each(['Bearer abc.def.ghi', 'bearer abc.def.ghi', '  BEARER   abc.def.ghi  '])(
    'accepts %j',
    (header) => {
      expect(extractBearerToken(header)).toBe('abc.def.ghi');
    },
  );

  it('accepts the mock tokens, which pad each segment ("=" mid-token)', () => {
    const token = 'eyJhbGciOiJIUzI1NiJ9.eyJ1c2VyIjp7fX0=.mock-signature';

    expect(extractBearerToken(`Bearer ${token}`)).toBe(token);
  });

  it.each([
    [undefined, 'missing_token'],
    ['', 'missing_token'],
    ['Basic dXNlcjpwYXNz', 'invalid_scheme'],
    ['abc.def.ghi', 'invalid_scheme'],
    ['Bearer', 'invalid_token'],
    ['Bearer a b', 'invalid_token'],
    ['Bearer <script>', 'invalid_token'],
    [`Bearer ${'a'.repeat(4097)}`, 'invalid_token'],
  ] as const)('rejects %j as %s', (header, reason) => {
    expect(reasonOf(header)).toBe(reason);
  });
});
