import type { ColumnType, Generated, GeneratedAlways } from 'kysely';

/**
 * Kysely table types. Column names are camelCase here and snake_case in Postgres
 * (CamelCasePlugin). Keep in sync with `migrations/`; integration tests catch drift.
 */
export interface FacilitiesTable {
  id: string;
  name: string;
  /** normalize_search_text(name): lowercased, unaccented, punctuation-folded. Indexed with GIN trigram. */
  nameSearch: GeneratedAlways<string>;
  address: string;
  /** geography(Point, 4326). Written as EWKT ('SRID=4326;POINT(lng lat)'); read via ST_X/ST_Y. */
  location: ColumnType<never, string, string>;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
}

export interface AmenitiesTable {
  id: Generated<number>;
  name: string;
  /** Case/accent-insensitive key used for exact amenity matching. */
  nameKey: GeneratedAlways<string>;
}

export interface FacilityAmenitiesTable {
  facilityId: string;
  amenityId: number;
}

export interface DB {
  facilities: FacilitiesTable;
  amenities: AmenitiesTable;
  facilityAmenities: FacilityAmenitiesTable;
}
