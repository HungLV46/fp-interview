import { NotImplementedException } from '@nestjs/common';
import { sql } from 'kysely';
import type { Database } from '../../../infrastructure/database/database';
import type { Facility, FacilitySummary } from '../domain/facility';
import { FacilitySearch, type Page, type SearchCriteria } from '../domain/facility-search';

/** Amenities change rarely; re-reading them on every filtered search is wasted round-trips. */
const AMENITY_CACHE_TTL_MS = 60_000;

/**
 * Postgres adapter. Search design (ADR-0003):
 *   candidates  name_search LIKE '%' || normalize_search_text($q) || '%'   (GIN pg_trgm)
 *   amenities   EXISTS per amenity / HAVING count = n over facility_amenities   (AND semantics)
 *   rank        0 exact, 1 prefix, 2 word-prefix, 3 substring
 *   order       (rank, name_search, id)  — total order, so keyset pagination never skips/repeats
 *   cursor      { f: fingerprint(query, amenities), rank, name, id }
 */
export class PostgresFacilitySearch extends FacilitySearch {
  private amenities:
    { readonly value: Promise<readonly string[]>; readonly expiresAt: number } | undefined;

  constructor(
    private readonly db: Database,
    private readonly now: () => number = Date.now,
  ) {
    super();
  }

  search(_criteria: SearchCriteria): Promise<Page<FacilitySummary>> {
    return Promise.reject(new NotImplementedException('Facility search is not implemented yet'));
  }

  async findById(id: string): Promise<Facility | null> {
    const row = await this.db
      .selectFrom('facilities as f')
      .select((eb) => [
        'f.id',
        'f.name',
        'f.address',
        'f.updatedAt',
        eb
          .selectFrom('facilityAmenities as fa')
          .innerJoin('amenities as a', 'a.id', 'fa.amenityId')
          .whereRef('fa.facilityId', '=', 'f.id')
          .select(sql<string[]>`coalesce(array_agg(a.name ORDER BY a.name), '{}')`.as('names'))
          .as('amenities'),
      ])
      .where('f.id', '=', id)
      .executeTakeFirst();

    if (row === undefined) return null;
    return {
      id: row.id,
      name: row.name,
      address: row.address,
      amenities: row.amenities ?? [],
      updatedAt: row.updatedAt,
    };
  }

  listAmenities(): Promise<readonly string[]> {
    const now = this.now();
    if (this.amenities === undefined || this.amenities.expiresAt <= now) {
      const value = this.db
        .selectFrom('amenities')
        .select('name')
        .orderBy('name')
        .execute()
        .then((rows) => rows.map((row) => row.name));
      // Don't cache a failed load.
      value.catch(() => (this.amenities = undefined));
      this.amenities = { value, expiresAt: now + AMENITY_CACHE_TTL_MS };
    }
    return this.amenities.value;
  }
}
