import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import type { AuthenticatedUser } from '../domain/authenticated-user';

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by AuthGuard on every non-public route. */
    user?: AuthenticatedUser;
  }
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthenticatedUser => {
    const { user } = context.switchToHttp().getRequest<FastifyRequest>();
    if (user === undefined) {
      throw new Error('@CurrentUser() used on a route that is not authenticated');
    }
    return user;
  },
);
