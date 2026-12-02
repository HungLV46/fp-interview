import { describe, expect, it, vi } from 'vitest';
import { UnauthenticatedError } from '../../../common/errors/domain-errors';
import type { AuthenticatedUser } from '../domain/authenticated-user';
import { TokenVerifier } from '../domain/token-verifier';
import { CachingTokenVerifier } from './caching-token-verifier';

class StubVerifier extends TokenVerifier {
  readonly verify = vi.fn<(token: string) => Promise<AuthenticatedUser>>();
}

function setup(expiresInMs = 60 * 60_000) {
  let now = 1_000_000;
  const inner = new StubVerifier();
  const user: AuthenticatedUser = {
    id: 'u1',
    email: 'a@b.c',
    membershipType: 'basic',
    expiresAt: now + expiresInMs,
  };
  inner.verify.mockResolvedValue(user);
  const onLookup = vi.fn();
  const verifier = new CachingTokenVerifier(inner, {
    ttlMs: 5 * 60_000,
    maxEntries: 100,
    now: () => now,
    onLookup,
  });
  return { verifier, inner, user, onLookup, advance: (ms: number) => (now += ms) };
}

describe('CachingTokenVerifier', () => {
  it('verifies once, then serves from cache', async () => {
    const { verifier, inner, user, onLookup } = setup();

    await expect(verifier.verify('t')).resolves.toBe(user);
    await expect(verifier.verify('t')).resolves.toBe(user);

    expect(inner.verify).toHaveBeenCalledTimes(1);
    expect(onLookup.mock.calls).toEqual([['miss'], ['hit']]);
  });

  it('collapses concurrent verifications of the same token (single-flight)', async () => {
    const { verifier, inner } = setup();

    await Promise.all(Array.from({ length: 10 }, () => verifier.verify('t')));

    expect(inner.verify).toHaveBeenCalledTimes(1);
  });

  it('re-verifies after the configured TTL', async () => {
    const { verifier, inner, advance } = setup();
    await verifier.verify('t');

    advance(5 * 60_000 + 1);
    await verifier.verify('t');

    expect(inner.verify).toHaveBeenCalledTimes(2);
  });

  it('never serves a cached user past the token expiry', async () => {
    const { verifier, inner, advance } = setup(30_000);
    await verifier.verify('t');

    advance(30_001);
    await verifier.verify('t');

    expect(inner.verify).toHaveBeenCalledTimes(2);
  });

  it('does not cache failures', async () => {
    const { verifier, inner, user } = setup();
    inner.verify.mockRejectedValueOnce(new UnauthenticatedError('invalid_token'));

    await expect(verifier.verify('t')).rejects.toBeInstanceOf(UnauthenticatedError);
    await expect(verifier.verify('t')).resolves.toBe(user);
  });
});
