import { createHash } from 'node:crypto';
import { LRUCache } from 'lru-cache';
import { UnauthenticatedError } from '../../../common/errors/domain-errors';
import type { AuthenticatedUser } from '../domain/authenticated-user';
import { TokenVerifier } from '../domain/token-verifier';

export interface CachingTokenVerifierOptions {
  readonly ttlMs: number;
  readonly maxEntries: number;
  readonly now?: () => number;
  readonly onLookup?: (result: 'hit' | 'miss') => void;
}

/**
 * Decorator that removes the verifier's latency from the hot path.
 *
 * - Key is SHA-256(token): raw bearer tokens are never held as map keys (heap dumps, debuggers).
 * - Entry TTL = min(configured TTL, token exp − now): a cached user never outlives its token.
 * - Single-flight: concurrent requests with the same token share one in-flight verification
 *   (typeahead bursts would otherwise fan out N slow calls).
 * - Failures are not cached, so a transient verifier error does not lock a user out.
 *
 * Trade-off: revocation is delayed by up to `ttlMs`. Acceptable for read-only search; see ADR-0008.
 */
export class CachingTokenVerifier extends TokenVerifier {
  private readonly cache: LRUCache<string, AuthenticatedUser, string>;
  private readonly now: () => number;

  constructor(
    private readonly inner: TokenVerifier,
    private readonly options: CachingTokenVerifierOptions,
  ) {
    super();
    this.now = options.now ?? Date.now;
    this.cache = new LRUCache<string, AuthenticatedUser, string>({
      max: options.maxEntries,
      ttl: options.ttlMs,
      perf: { now: this.now },
      // Read the clock on every lookup (default caches it for 1 ms); negligible next to a SHA-256.
      ttlResolution: 0,
      fetchMethod: async (_key, _stale, { options: entry, context: token }) => {
        const user = await this.inner.verify(token);
        entry.ttl = Math.max(1, Math.min(this.options.ttlMs, user.expiresAt - this.now()));
        return user;
      },
    });
  }

  async verify(token: string): Promise<AuthenticatedUser> {
    const key = createHash('sha256').update(token).digest('base64url');
    const status: LRUCache.Status<string, AuthenticatedUser, string> = {};
    try {
      const user = await this.cache.fetch(key, { context: token, status });
      // lru-cache types allow undefined (aborted fetch); our fetchMethod never yields it.
      if (user === undefined) throw new UnauthenticatedError('invalid_token');
      return user;
    } finally {
      this.options.onLookup?.(status.fetch === 'hit' ? 'hit' : 'miss');
    }
  }
}
