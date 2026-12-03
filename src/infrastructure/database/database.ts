import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { DB } from './database.schema';

/**
 * Injectable, typed database handle. Extending Kysely gives Nest a class token,
 * so consumers write `constructor(private readonly db: Database)` with no `@Inject()`.
 */
export class Database extends Kysely<DB> {}

export interface DatabaseOptions {
  readonly url: string;
  readonly poolMax: number;
  readonly statementTimeoutMs: number;
  readonly applicationName?: string;
}

export function createDatabase(options: DatabaseOptions): Database {
  const pool = new Pool({
    connectionString: options.url,
    max: options.poolMax,
    connectionTimeoutMillis: 2_000,
    idleTimeoutMillis: 30_000,
    application_name: options.applicationName ?? 'facility-search-api',
    // Server-side guard: a pathological query cannot hold a connection forever.
    statement_timeout: options.statementTimeoutMs,
  });
  return new Database({ dialect: new PostgresDialect({ pool }), plugins: [new CamelCasePlugin()] });
}
