import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { describe, expect, it } from 'vitest';
import {
  DependencyUnavailableError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
} from './domain-errors';
import { toProblemResponse } from './problem-details';

const context = { instance: '/v1/facilities/x', requestId: 'req-1' };

describe('toProblemResponse', () => {
  it('maps validation errors to 400 with field issues', () => {
    const { problem } = toProblemResponse(
      new ValidationError([{ path: 'limit', message: 'Too big' }]),
      context,
    );

    expect(problem).toMatchObject({
      status: 400,
      code: 'validation_failed',
      type: '/problems/validation_failed',
      instance: '/v1/facilities/x',
      requestId: 'req-1',
      errors: [{ path: 'limit', message: 'Too big' }],
    });
  });

  it('maps not-found errors to 404', () => {
    expect(toProblemResponse(new NotFoundError('Facility', 'x'), context).problem.status).toBe(404);
  });

  it.each([
    ['missing_token', 'Bearer realm="facility-search"'],
    ['invalid_scheme', 'Bearer realm="facility-search"'],
  ] as const)('omits the error attribute for %s (RFC 6750 §3)', (reason, header) => {
    const response = toProblemResponse(new UnauthenticatedError(reason), context);

    expect(response.problem.status).toBe(401);
    expect(response.headers['www-authenticate']).toBe(header);
  });

  it.each(['invalid_token', 'expired_token'] as const)('flags %s as invalid_token', (reason) => {
    const response = toProblemResponse(new UnauthenticatedError(reason), context);

    expect(response.headers['www-authenticate']).toContain('error="invalid_token"');
  });

  it('maps Nest HTTP exceptions, keeping safe 4xx messages', () => {
    const { problem } = toProblemResponse(new NotFoundException('Cannot GET /nope'), context);

    expect(problem).toMatchObject({ status: 404, code: 'not_found', detail: 'Cannot GET /nope' });
  });

  it('maps throttling to 429 rate_limited', () => {
    expect(toProblemResponse(new ThrottlerException(), context).problem.code).toBe('rate_limited');
  });

  it('maps Fastify client errors by statusCode', () => {
    const fastifyError = Object.assign(new Error('Body is not valid JSON'), { statusCode: 400 });

    expect(toProblemResponse(fastifyError, context).problem).toMatchObject({
      status: 400,
      detail: 'Body is not valid JSON',
    });
  });

  it('never leaks details of server faults', () => {
    const fromHttp = toProblemResponse(
      new ServiceUnavailableException('db pool exhausted'),
      context,
    );
    const fromDependency = toProblemResponse(new DependencyUnavailableError('postgres'), context);
    const fromUnknown = toProblemResponse(new Error('secret internals'), context);

    expect(fromHttp.problem.detail).toBeUndefined();
    expect(JSON.stringify(fromDependency.problem)).not.toContain('postgres');
    expect(fromUnknown.problem).toMatchObject({
      status: 500,
      detail: 'An unexpected error occurred.',
    });
    expect([fromHttp, fromDependency, fromUnknown].every((r) => r.isServerFault)).toBe(true);
  });

  it('treats non-error throwables as unexpected', () => {
    expect(toProblemResponse('boom', context).problem.status).toBe(500);
    expect(toProblemResponse(new BadRequestException(), context).isServerFault).toBe(false);
  });
});
