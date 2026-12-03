import { type ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';

export const RATE_LIMIT_POLICY = 'rate-limit:policy';
export type RateLimitPolicy = 'default' | 'search';

/**
 * Typeahead fires a request per keystroke, so search gets a larger, separate budget.
 * Each route belongs to exactly one policy; see `isPolicy` in rate-limit.module.ts.
 */
export const SearchRateLimit = (): MethodDecorator & ClassDecorator =>
  SetMetadata(RATE_LIMIT_POLICY, 'search');

export function policyOf(context: ExecutionContext): RateLimitPolicy {
  const policy: unknown =
    Reflect.getMetadata(RATE_LIMIT_POLICY, context.getHandler()) ??
    Reflect.getMetadata(RATE_LIMIT_POLICY, context.getClass());
  return policy === 'search' ? 'search' : 'default';
}

/**
 * Runs *after* AuthGuard, so authenticated traffic is limited per user (fair across NAT/proxies),
 * anonymous traffic (login) per client IP. Pre-auth flood protection belongs at the edge (ADR-0011).
 */
@Injectable()
export class RateLimitGuard extends ThrottlerGuard {
  protected override getTracker(request: Record<string, unknown>): Promise<string> {
    const { user, ip } = request as unknown as FastifyRequest;
    return Promise.resolve(user ? `user:${user.id}` : `ip:${ip}`);
  }
}
