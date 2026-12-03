import { z } from 'zod';
import { type Env, envSchema } from './env.schema';

/**
 * Typed, grouped view of the environment that the rest of the code depends on.
 * Modules never read `process.env` directly; they receive this object via DI.
 */
export interface AppConfig {
  readonly env: Env['NODE_ENV'];
  readonly server: {
    readonly host: string;
    readonly port: number;
    readonly requestTimeoutMs: number;
    readonly bodyLimitBytes: number;
    readonly shutdownTimeoutMs: number;
    readonly corsOrigins: readonly string[];
    readonly trustProxy: boolean;
  };
  readonly build: { readonly version: string; readonly commit: string };
  readonly log: { readonly level: Env['LOG_LEVEL'] };
  readonly database: {
    readonly url: string;
    readonly poolMax: number;
    readonly statementTimeoutMs: number;
  };
  readonly auth: {
    readonly mockLoginEnabled: boolean;
    readonly cacheTtlMs: number;
    readonly cacheMaxEntries: number;
  };
  readonly rateLimit: {
    readonly windowMs: number;
    readonly searchMax: number;
    readonly defaultMax: number;
  };
  readonly search: { readonly defaultLimit: number; readonly maxLimit: number };
  readonly docs: { readonly enabled: boolean };
}

export const APP_CONFIG = Symbol('APP_CONFIG');

export class InvalidConfigError extends Error {
  constructor(readonly issues: string) {
    super(`Invalid environment configuration:\n${issues}`);
    this.name = 'InvalidConfigError';
  }
}

export function loadConfig(source: Readonly<Record<string, string | undefined>>): AppConfig {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    throw new InvalidConfigError(z.prettifyError(parsed.error));
  }
  const env = parsed.data;
  return {
    env: env.NODE_ENV,
    server: {
      host: env.HOST,
      port: env.PORT,
      requestTimeoutMs: env.REQUEST_TIMEOUT_MS,
      bodyLimitBytes: env.BODY_LIMIT_BYTES,
      shutdownTimeoutMs: env.SHUTDOWN_TIMEOUT_MS,
      corsOrigins: env.CORS_ORIGINS,
      trustProxy: env.TRUST_PROXY,
    },
    build: { version: env.APP_VERSION, commit: env.GIT_COMMIT },
    log: { level: env.LOG_LEVEL },
    database: {
      url: env.DATABASE_URL,
      poolMax: env.DATABASE_POOL_MAX,
      statementTimeoutMs: env.DATABASE_STATEMENT_TIMEOUT_MS,
    },
    auth: {
      mockLoginEnabled: env.AUTH_MOCK_LOGIN_ENABLED,
      cacheTtlMs: env.AUTH_CACHE_TTL_MS,
      cacheMaxEntries: env.AUTH_CACHE_MAX_ENTRIES,
    },
    rateLimit: {
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      searchMax: env.RATE_LIMIT_SEARCH_MAX,
      defaultMax: env.RATE_LIMIT_DEFAULT_MAX,
    },
    search: { defaultLimit: env.SEARCH_DEFAULT_LIMIT, maxLimit: env.SEARCH_MAX_LIMIT },
    docs: { enabled: env.DOCS_ENABLED },
  };
}
