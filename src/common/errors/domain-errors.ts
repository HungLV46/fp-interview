/**
 * Framework-agnostic errors raised by services and adapters.
 * They carry intent (what went wrong), never HTTP details; the mapping to status codes
 * lives in exactly one place: `problem-details.ts`.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export interface FieldIssue {
  readonly path: string;
  readonly message: string;
}

export class ValidationError extends DomainError {
  readonly code = 'validation_failed';

  constructor(readonly issues: readonly FieldIssue[]) {
    super('The request is invalid.');
  }
}

export class NotFoundError extends DomainError {
  readonly code = 'not_found';

  constructor(
    readonly resource: string,
    readonly id: string,
  ) {
    super(`${resource} '${id}' was not found.`);
  }
}

export type UnauthenticatedReason =
  'missing_token' | 'invalid_scheme' | 'invalid_token' | 'expired_token' | 'invalid_credentials';

export class UnauthenticatedError extends DomainError {
  readonly code = 'unauthenticated';

  constructor(readonly reason: UnauthenticatedReason) {
    super('Authentication is required.');
  }
}

/** A dependency (database, search engine) cannot serve the request right now. */
export class DependencyUnavailableError extends DomainError {
  readonly code = 'dependency_unavailable';

  constructor(readonly dependency: string) {
    super(`${dependency} is unavailable.`);
  }
}
