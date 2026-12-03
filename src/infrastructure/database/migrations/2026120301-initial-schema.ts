import { type Kysely, sql } from 'kysely';

/**
 * Initial schema. See docs/adr/0003-search-strategy.md and 0004-data-storage.md for the reasoning.
 * Migrations take `Kysely<unknown>` on purpose: they must not depend on the *current* app types.
 */
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`CREATE EXTENSION IF NOT EXISTS pg_trgm`.execute(db);
  await sql`CREATE EXTENSION IF NOT EXISTS unaccent`.execute(db);
  await sql`CREATE EXTENSION IF NOT EXISTS postgis`.execute(db);

  // One normalizer for index time AND query time, so they can never disagree.
  // unaccent() is only STABLE (it resolves its dictionary via search_path); pinning the dictionary
  // explicitly makes the wrapper safe to declare IMMUTABLE, which generated columns and indexes require.
  await sql`
    CREATE FUNCTION normalize_search_text(input text) RETURNS text
      LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
      RETURN btrim(
        regexp_replace(
          regexp_replace(lower(public.unaccent('public.unaccent'::regdictionary, input)), '[''’]', '', 'g'),
          '[^[:alnum:]]+', ' ', 'g'
        )
      )
  `.execute(db);

  await sql`
    CREATE TABLE facilities (
      id          text PRIMARY KEY CHECK (id ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
      name        text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
      name_search text GENERATED ALWAYS AS (normalize_search_text(name)) STORED,
      address     text NOT NULL CHECK (char_length(address) BETWEEN 1 AND 500),
      location    geography(Point, 4326) NOT NULL,
      created_at  timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz NOT NULL DEFAULT now()
    )
  `.execute(db);

  // Substring / word-prefix search (LIKE '%q%') and similarity ranking.
  await sql`CREATE INDEX facilities_name_search_trgm_idx ON facilities USING gin (name_search gin_trgm_ops)`.execute(
    db,
  );
  // Prefix search (LIKE 'q%') and the keyset sort order (name_search, id).
  await sql`CREATE INDEX facilities_name_search_sort_idx ON facilities (name_search text_pattern_ops, id)`.execute(
    db,
  );
  // Geo search (stretch goal): ST_DWithin / KNN ordering.
  await sql`CREATE INDEX facilities_location_gist_idx ON facilities USING gist (location)`.execute(
    db,
  );

  await sql`
    CREATE TABLE amenities (
      id       smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      name     text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 100),
      name_key text GENERATED ALWAYS AS (normalize_search_text(name)) STORED UNIQUE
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
      -- Explicit columns: a whole-row OLD/NEW reference is not allowed on tables with generated columns.
      WHEN ((OLD.name, OLD.address, OLD.location) IS DISTINCT FROM (NEW.name, NEW.address, NEW.location))
      EXECUTE FUNCTION touch_updated_at()
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`DROP TABLE IF EXISTS facility_amenities, amenities, facilities`.execute(db);
  await sql`DROP FUNCTION IF EXISTS touch_updated_at(), normalize_search_text(text)`.execute(db);
}
