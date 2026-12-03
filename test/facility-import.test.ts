import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, type Database } from '../src/infrastructure/database/database';
import { importFacilities } from '../src/modules/facilities/infrastructure/facility-import';
import { FACILITIES } from './support/fixtures';
import { createTestDatabase, type TestDatabase } from './support/test-database';

describe('importFacilities + schema', () => {
  let database: TestDatabase;
  let db: Database;

  beforeAll(async () => {
    database = await createTestDatabase();
    db = createDatabase({ url: database.url, poolMax: 2, statementTimeoutMs: 5_000 });
  });
  afterAll(async () => {
    await db.destroy();
    await database.drop();
  });

  it('is idempotent: re-importing updates rows instead of duplicating them', async () => {
    await importFacilities(db, FACILITIES);
    await importFacilities(db, [
      { ...FACILITIES[0]!, name: 'City Fitness Central II', facilities: ['Pool'] },
    ]);

    const facilities = await db
      .selectFrom('facilities')
      .select(['id', 'name'])
      .orderBy('id')
      .execute();
    const links = await db
      .selectFrom('facilityAmenities')
      .selectAll()
      .where('facilityId', '=', 'facility-001')
      .execute();

    expect(facilities).toHaveLength(FACILITIES.length);
    expect(facilities[0]?.name).toBe('City Fitness Central II');
    expect(links).toHaveLength(1);
  });

  it.each([
    ['City Fitness Central', 'city fitness central'],
    ['Suburban Strength & Co', 'suburban strength co'],
    ['Café Électrique Gym', 'cafe electrique gym'],
    ["Gold's Gym", 'golds gym'],
    ['  24/7  Access ', '24 7 access'],
  ])('normalizes %j to %j (one normalizer for index and query time)', async (input, expected) => {
    const { rows } = await sql<{
      normalized: string;
    }>`SELECT normalize_search_text(${input}) AS normalized`.execute(db);

    expect(rows[0]?.normalized).toBe(expected);
  });

  it('treats amenity names case-insensitively as one amenity', async () => {
    await importFacilities(db, [{ ...FACILITIES[1]!, facilities: ['parking', 'PARKING'] }]);

    const parking = await db
      .selectFrom('amenities')
      .select('name')
      .where('nameKey', '=', 'parking')
      .execute();
    expect(parking).toEqual([{ name: 'Parking' }]);
  });
});
