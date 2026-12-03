import { describe, expect, it, vi } from 'vitest';
import { UnauthenticatedError } from '../../../common/errors/domain-errors';
import { MockTokenVerifier } from './mock-token-verifier';

const NOW = Date.UTC(2026, 11, 3);
const user = {
  id: 'user-123',
  email: 'jane@example.com',
  name: 'Jane',
  membershipType: 'premium' as const,
};

function mockToken(payload: unknown): string {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.mock-signature`;
}

async function reasonOf(promise: Promise<unknown>) {
  const error: unknown = await promise.catch((e: unknown) => e);
  return error instanceof UnauthenticatedError ? error.reason : error;
}

describe('MockTokenVerifier', () => {
  it('returns the domain user with the token expiry', async () => {
    const verifier = new MockTokenVerifier(
      () => Promise.resolve(user),
      () => NOW,
    );

    await expect(verifier.verify(mockToken({ user, exp: NOW + 60_000 }))).resolves.toEqual({
      id: 'user-123',
      email: 'jane@example.com',
      membershipType: 'premium',
      expiresAt: NOW + 60_000,
    });
  });

  it('rejects expired tokens without paying for the slow verify call', async () => {
    const slowVerify = vi.fn();
    const verifier = new MockTokenVerifier(slowVerify, () => NOW);

    expect(await reasonOf(verifier.verify(mockToken({ user, exp: NOW })))).toBe('expired_token');
    expect(slowVerify).not.toHaveBeenCalled();
  });

  it.each([
    ['not a JWT', 'garbage'],
    ['payload not JSON', 'a.bm90IGpzb24.c'],
    ['missing exp', mockToken({ user })],
    [
      'wrong membership type',
      mockToken({ user: { ...user, membershipType: 'gold' }, exp: NOW + 1 }),
    ],
  ])('rejects %s as invalid_token', async (_case, token) => {
    const verifier = new MockTokenVerifier(
      () => Promise.resolve(user),
      () => NOW,
    );

    expect(await reasonOf(verifier.verify(token))).toBe('invalid_token');
  });

  it('maps verifier failures and malformed results to invalid_token', async () => {
    const token = mockToken({ user, exp: NOW + 1 });

    expect(
      await reasonOf(
        new MockTokenVerifier(
          () => Promise.reject(new Error('x')),
          () => NOW,
        ).verify(token),
      ),
    ).toBe('invalid_token');
    expect(
      await reasonOf(
        new MockTokenVerifier(
          () => Promise.resolve({ id: 1 }),
          () => NOW,
        ).verify(token),
      ),
    ).toBe('invalid_token');
  });
});
