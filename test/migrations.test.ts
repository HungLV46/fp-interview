import { type Kysely, sql } from 'kysely';
import { NO_MIGRATIONS } from 'kysely/migration';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../src/infrastructure/database/database';
import { migrations } from '../src/infrastructure/database/migrations';
import { createMigrator } from '../src/infrastructure/database/migrator';
import { createTestDatabase, type TestDatabase } from './support/test-database';

describe('migrations', () => {
  let database: TestDatabase;
  let db: Database;

  beforeAll(async () => {
    database = await createTestDatabase(); // cloned from the migrated template
    db = createDatabase({ url: database.url, poolMax: 1, statementTimeoutMs: 10_000 });
  });
  afterAll(async () => {
    await db.destroy();
    await database.drop();
  });

  const tables = async () =>
    (
      await sql<{ name: string }>`
        SELECT table_name AS name FROM information_schema.tables
        WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name NOT LIKE 'kysely_%' AND table_name <> 'spatial_ref_sys'
        ORDER BY 1`.execute(db)
    ).rows.map((row) => row.name);

  it('are registered in apply order', () => {
    const names = Object.keys(migrations);

    expect(names).toEqual([...names].sort());
  });

  it('fully revert and re-apply (down is complete, up is repeatable)', async () => {
    const migrator = createMigrator(db as Kysely<unknown>);
    expect(await tables()).toEqual(['amenities', 'facilities', 'facility_amenities']);

    const down = await migrator.migrateTo(NO_MIGRATIONS);
    expect(down.error).toBeUndefined();
    expect(await tables()).toEqual([]);

    const up = await migrator.migrateToLatest();
    expect(up.error).toBeUndefined();
    expect(await tables()).toEqual(['amenities', 'facilities', 'facility_amenities']);
  });
});
