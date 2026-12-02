import type { Generated } from 'kysely';

/**
 * Kysely table types. Column names are camelCase here and snake_case in Postgres
 * (CamelCasePlugin). Keep in sync with `migrations/`; integration tests catch drift.
 */
export interface FacilitiesTable {
  id: string;
  name: string;
  /** normalizeSearchText(name), written by the importer (ADR-0006). Indexed (B-tree on the "C" collation, for prefix match and keyset order). */
  nameSearch: string;
  address: string;
  createdAt: Generated<Date>;
  updatedAt: Generated<Date>;
}

export interface AmenitiesTable {
  id: Generated<number>;
  name: string;
  /** normalizeSearchText(name): case/accent-insensitive unique key for exact amenity matching. */
  nameKey: string;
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
