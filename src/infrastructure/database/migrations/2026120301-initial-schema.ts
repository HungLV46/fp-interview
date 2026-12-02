import { type Kysely, sql } from 'kysely';

/**
 * Initial schema. See docs/adr/0003-search-strategy.md and 0004-data-storage.md for the reasoning.
 * `name_search` / `name_key` are plain columns filled by `normalizeSearchText()` (ADR-0006); there is no SQL normalizer.
 * Migrations take `Kysely<unknown>` on purpose: they must not depend on the *current* app types.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    CREATE TABLE facilities (
      id          text PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
      name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
      name_search text NOT NULL,
      address     text NOT NULL CHECK (char_length(address) BETWEEN 1 AND 500),
      created_at  timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  // One index for prefix search (LIKE 'q%') and the keyset order. Both columns use the "C" collation, the
  // same one the query sorts and compares with: text_pattern_ops would serve LIKE but not ORDER BY / row compare.
  await sql`CREATE INDEX facilities_name_search_sort_idx ON facilities ((name_search COLLATE "C"), (id COLLATE "C"))`.execute(
    db,
  );

  await sql`
    CREATE TABLE amenities (
      id       smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name     text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
      name_key text NOT NULL UNIQUE
    )
  `.execute(db);

  await sql`
    CREATE TABLE facility_amenities (
      facility_id text     NOT NULL REFERENCES facilities (id) ON DELETE CASCADE,
      amenity_id  smallint NOT NULL REFERENCES amenities (id) ON DELETE RESTRICT,
      PRIMARY KEY (facility_id, amenity_id)
    )
  `.execute(db);
  // Reverse lookup for the amenity filter: amenity -> facilities.
  await sql`CREATE INDEX facility_amenities_amenity_idx ON facility_amenities (amenity_id, facility_id)`.execute(
    db,
  );

  // updated_at drives ETags on the details endpoint.
  await sql`
    CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      NEW.updated_at := now();
      RETURN NEW;
    END
    $$
  `.execute(db);
  await sql`
    CREATE TRIGGER facilities_touch_updated_at BEFORE UPDATE ON facilities
      FOR EACH ROW
      WHEN ((OLD.name, OLD.address) IS DISTINCT FROM (NEW.name, NEW.address))
      EXECUTE FUNCTION touch_updated_at()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS facility_amenities, amenities, facilities`.execute(db);
  await sql`DROP FUNCTION IF EXISTS touch_updated_at()`.execute(db);
}
