import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';
import type { TestProject } from 'vitest/node';
import { migrateToLatest } from '../../src/infrastructure/database/migrator';
import { POSTGRES_IMAGE, TEMPLATE_DATABASE } from './postgres-image';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Connection URL to the maintenance database; test files clone TEMPLATE_DATABASE from it. */
    postgresAdminUrl: string;
  }
}

/**
 * One container per test run. Migrations run once into a template database; each test file then
 * gets an isolated clone (CREATE DATABASE … TEMPLATE), which takes milliseconds.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  const container: StartedPostgreSqlContainer = await new PostgreSqlContainer(POSTGRES_IMAGE)
    .withDatabase(TEMPLATE_DATABASE)
    .start();

  const db = new Kysely<unknown>({
    dialect: new PostgresDialect({
      pool: new Pool({ connectionString: container.getConnectionUri() }),
    }),
  });
  try {
    const { error } = await migrateToLatest(db);
    if (error !== undefined)
      throw error instanceof Error ? error : new Error('Migration failed', { cause: error });
  } finally {
    await db.destroy(); // a template must have no open connections to be cloned
  }

  const adminUrl = new URL(container.getConnectionUri());
  adminUrl.pathname = '/postgres';
  project.provide('postgresAdminUrl', adminUrl.toString());

  return async () => {
    await container.stop();
  };
}
