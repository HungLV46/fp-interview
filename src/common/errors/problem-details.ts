import { STATUS_CODES } from 'node:http';
import { HttpException } from '@nestjs/common';
import { z } from 'zod';
import {
  DependencyUnavailableError,
  DomainError,
  NotFoundError,
  UnauthenticatedError,
  ValidationError,
  type UnauthenticatedReason,
} from './domain-errors';

/**
 * RFC 9457 Problem Details (supersedes RFC 7807). Every non-2xx response uses this shape,
 * including framework errors (unknown routes, body parse errors) and rate limiting.
 */
export const problemDetailsSchema = z
  .object({
    type: z.string().meta({ examples: ['/problems/validation_failed'] }),
    title: z.string().meta({ examples: ['Bad Request'] }),
    status: z
      .number()
      .int()
      .meta({ examples: [400] }),
    detail: z
      .string()
      .optional()
      .meta({ examples: ['The request is invalid.'] }),
    instance: z.string().meta({ examples: ['/v1/facilities?limit=0'] }),
    code: z.string().meta({
      description: 'Stable, machine-readable error code.',
      examples: ['validation_failed'],
    }),
    requestId: z.string().meta({ examples: ['5f0c3f0e-5d1b-4c39-9b0e-8c1f2c1d9a7e'] }),
    errors: z
      .array(z.object({ path: z.string(), message: z.string() }))
      .optional()
      .meta({ description: 'Field-level issues, present on validation errors.' }),
  })
  .meta({ id: 'ProblemDetails' });

export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

export const PROBLEM_CONTENT_TYPE = 'application/problem+json';

export interface ProblemResponse {
  readonly problem: ProblemDetails;
  readonly headers: Readonly<Record<string, string>>;
  /** True for unexpected failures that must be logged with their stack trace. */
  readonly isServerFault: boolean;
}

interface RequestContext {
  readonly instance: string;
  readonly requestId: string;
}

const HTTP_CODES: Readonly<Record<number, string>> = {
  400: 'bad_request',
  401: 'unauthenticated',
  403: 'forbidden',
  404: 'not_found',
  405: 'method_not_allowed',
  406: 'not_acceptable',
  413: 'payload_too_large',
  415: 'unsupported_media_type',
  429: 'rate_limited',
  501: 'not_implemented',
  503: 'service_unavailable',
};

function problem(
  status: number,
  code: string,
  context: RequestContext,
  extra: Partial<Pick<ProblemDetails, 'detail' | 'errors'>> = {},
): ProblemDetails {
  return {
    type: `/problems/${code}`,
    title: STATUS_CODES[status] ?? 'Error',
    status,
    instance: context.instance,
    code,
    requestId: context.requestId,
    ...extra,
  };
}

/** RFC 6750 §3: no `error` attribute when the request simply lacked credentials. */
function wwwAuthenticate(reason: UnauthenticatedReason): string {
  const realm = 'Bearer realm="facility-search"';
  if (reason === 'expired_token')
    return `${realm}, error="invalid_token", error_description="The access token expired"`;
  if (reason === 'invalid_token')
    return `${realm}, error="invalid_token", error_description="The access token is invalid"`;
  return realm;
}

function fromDomainError(error: DomainError, context: RequestContext): ProblemResponse {
  if (error instanceof ValidationError) {
    return {
      problem: problem(400, error.code, context, {
        detail: error.message,
        errors: [...error.issues],
      }),
      headers: {},
      isServerFault: false,
    };
  }
  if (error instanceof NotFoundError) {
    return {
      problem: problem(404, error.code, context, { detail: error.message }),
      headers: {},
      isServerFault: false,
    };
  }
  if (error instanceof UnauthenticatedError) {
    return {
      problem: problem(401, error.code, context, { detail: error.message }),
      headers: { 'www-authenticate': wwwAuthenticate(error.reason) },
      isServerFault: false,
    };
  }
  if (error instanceof DependencyUnavailableError) {
    // Do not reveal which dependency failed to the client; it is in the logs.
    return {
      problem: problem(503, 'service_unavailable', context),
      headers: { 'retry-after': '5' },
      isServerFault: true,
    };
  }
  return unexpected(context);
}

function fromHttpStatus(status: number, context: RequestContext, detail?: string): ProblemResponse {
  const isServerFault = status >= 500;
  return {
    problem: problem(
      status,
      HTTP_CODES[status] ?? (isServerFault ? 'internal_error' : 'http_error'),
      context,
      {
        // Client-error messages from Nest/Fastify are generic and safe; server-error messages are not echoed.
        ...(detail !== undefined && !isServerFault ? { detail } : {}),
      },
    ),
    headers: {},
    isServerFault,
  };
}

function unexpected(context: RequestContext): ProblemResponse {
  return {
    problem: problem(500, 'internal_error', context, { detail: 'An unexpected error occurred.' }),
    headers: {},
    isServerFault: true,
  };
}

/** Fastify raises plain errors with a numeric `statusCode` (e.g. malformed JSON, body too large). */
function fastifyStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('statusCode' in error)) return undefined;
  const { statusCode } = error;
  return typeof statusCode === 'number' && statusCode >= 400 && statusCode < 600
    ? statusCode
    : undefined;
}

/** Pure mapping from any thrown value to a problem response. The single place errors meet HTTP. */
export function toProblemResponse(error: unknown, context: RequestContext): ProblemResponse {
  if (error instanceof DomainError) return fromDomainError(error, context);
  if (error instanceof HttpException) {
    const response = error.getResponse();
    const message = typeof response === 'string' ? response : error.message;
    return fromHttpStatus(error.getStatus(), context, message);
  }
  const status = fastifyStatus(error);
  if (status !== undefined) {
    return fromHttpStatus(status, context, error instanceof Error ? error.message : undefined);
  }
  return unexpected(context);
}
