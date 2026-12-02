import { sql, type SqlBool } from 'kysely';
import { z } from 'zod';
import {
  assertCursorMatches,
  decodeCursor,
  encodeCursor,
  queryFingerprint,
} from '../../../common/pagination/cursor';
import type { Database } from '../../../infrastructure/database/database';
import type { Facility, FacilitySummary } from '../domain/facility';
import { FacilitySearch, type Page, type SearchCriteria } from '../domain/facility-search';

/** Amenities change rarely; re-reading them on every filtered search is wasted round-trips. */
const AMENITY_CACHE_TTL_MS = 60_000;

const cursorSchema = z.object({
  f: z.string(),
  n: z.string(),
  i: z.string(),
});

/** LIKE metacharacters are escaped; normalization already folds them to spaces, this is defence in depth. */
/* Postgres LIKE uses backslash as its default escape character, so no ESCAPE clause is needed. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (char) => `\\${char}`);

/**
 * Postgres adapter. Search design (ADR-0007, which narrows ADR-0003):
 *   match       name_search LIKE $q || '%'   (prefix; B-tree on the "C" collation)
 *   amenities   one EXISTS ... IN (names) over facility_amenities   (OR semantics)
 *   order       (name_search, id)  — total order, so keyset pagination never skips/repeats
 *   cursor      { f: fingerprint(query, amenities), n: name_search, i: id }
 * Substring matching and relevance ranking are deliberately not implemented (ADR-0007).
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

  async search(criteria: SearchCriteria): Promise<Page<FacilitySummary>> {
    const normalized = criteria.query ?? ''; // normalized by the service (ADR-0006)
    const amenities = [...criteria.amenities].sort();
    const fingerprint = queryFingerprint([normalized, amenities]);

    const after =
      criteria.cursor === undefined ? undefined : decodeCursor(criteria.cursor, cursorSchema);
    if (after !== undefined) assertCursorMatches(after.f, fingerprint);

    const like = escapeLike(normalized);
    // COLLATE "C" matches the sort index (which makes LIKE prefix and the keyset order index-served) and keeps the order identical in every environment.
    const rows = await this.db
      .selectFrom('facilities as f')
      .select(['f.id', 'f.name', 'f.address', 'f.nameSearch'])
      .$if(normalized !== '', (qb) => qb.where(sql<SqlBool>`f.name_search LIKE ${`${like}%`}`))
      .$if(amenities.length > 0, (qb) =>
        qb.where((eb) =>
          eb.exists(
            eb
              .selectFrom('facilityAmenities as fa')
              .innerJoin('amenities as a', 'a.id', 'fa.amenityId')
              .whereRef('fa.facilityId', '=', 'f.id')
              .where('a.name', 'in', amenities)
              .select(sql.lit(1).as('one')),
          ),
        ),
      )
      .$if(after !== undefined, (qb) =>
        qb.where(
          sql<SqlBool>`(f.name_search COLLATE "C", f.id COLLATE "C") > (${after?.n}::text, ${after?.i}::text)`,
        ),
      )
      .orderBy(sql`f.name_search COLLATE "C"`)
      .orderBy(sql`f.id COLLATE "C"`)
      .limit(criteria.limit + 1)
      .execute();

    const pageRows = rows.slice(0, criteria.limit);
    const last = pageRows.at(-1);
    return {
      items: pageRows.map(({ id, name, address }) => ({ id, name, address })),
      nextCursor:
        rows.length > criteria.limit && last !== undefined
          ? encodeCursor({ f: fingerprint, n: last.nameSearch, i: last.id })
          : null,
    };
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
      value.catch(() => {
        if (this.amenities?.value === value) this.amenities = undefined;
      });
      this.amenities = { value, expiresAt: now + AMENITY_CACHE_TTL_MS };
    }
    return this.amenities.value;
  }
}
