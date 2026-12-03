import { z } from 'zod';

const booleanString = z.enum(['true', 'false']).transform((value) => value === 'true');

const commaSeparated = z.string().transform((value) =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0),
);

const positiveInt = z.coerce.number().int().positive();

/**
 * Single source of truth for runtime configuration (12-factor).
 * Parsed once at boot; an invalid environment aborts startup instead of failing on first request.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    HOST: z.string().default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    APP_VERSION: z.string().default('0.0.0-dev'),
    GIT_COMMIT: z.string().default('unknown'),

    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    DATABASE_POOL_MAX: positiveInt.default(10),
    DATABASE_STATEMENT_TIMEOUT_MS: positiveInt.default(2000),

    CORS_ORIGINS: commaSeparated.default([]),
    /** Set behind a load balancer so request.ip (rate limiting, logs) is the client, not the LB. */
    TRUST_PROXY: booleanString.default(false),
    REQUEST_TIMEOUT_MS: positiveInt.default(5000),
    BODY_LIMIT_BYTES: positiveInt.default(16_384),
    SHUTDOWN_TIMEOUT_MS: positiveInt.default(10_000),

    AUTH_MOCK_LOGIN_ENABLED: booleanString.default(false),
    AUTH_CACHE_TTL_MS: positiveInt.default(300_000),
    AUTH_CACHE_MAX_ENTRIES: positiveInt.default(10_000),

    RATE_LIMIT_WINDOW_MS: positiveInt.default(60_000),
    RATE_LIMIT_SEARCH_MAX: positiveInt.default(300),
    RATE_LIMIT_DEFAULT_MAX: positiveInt.default(120),

    SEARCH_DEFAULT_LIMIT: positiveInt.default(20),
    SEARCH_MAX_LIMIT: positiveInt.max(500).default(100),

    DOCS_ENABLED: booleanString.default(true),
  })
  .refine((env) => env.SEARCH_DEFAULT_LIMIT <= env.SEARCH_MAX_LIMIT, {
    error: 'SEARCH_DEFAULT_LIMIT must be <= SEARCH_MAX_LIMIT',
    path: ['SEARCH_DEFAULT_LIMIT'],
  });

export type Env = z.infer<typeof envSchema>;
