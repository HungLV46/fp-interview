import { z } from 'zod';
import type { Database } from '../../../infrastructure/database/database';
import { normalizeSearchText } from '../domain/search-text';

/** The fields of `assets/facilities.json` this API stores. Other source fields are dropped on parse. */
export const sourceFacilitySchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
  name: z.string().trim().min(1).max(200),
  address: z.string().trim().min(1).max(500),
  facilities: z.array(z.string().trim().min(1).max(100)),
});

export type SourceFacility = z.infer<typeof sourceFacilitySchema>;

export interface ImportResult {
  readonly facilities: number;
  readonly amenities: number;
}

const BATCH_SIZE = 1_000;

/**
 * Idempotent upsert of source records, in one transaction (all-or-nothing).
 * Callers validate first and fail the whole import on any invalid record: silently skipping rows
 * from a curated dataset hides upstream bugs (see docs/requirements.md, "Data observations").
 */
export async function importFacilities(
  db: Database,
  records: readonly SourceFacility[],
): Promise<ImportResult> {
  return db.transaction().execute(async (trx) => {
    const amenityNames = [...new Set(records.flatMap((record) => record.facilities))];

    if (amenityNames.length > 0) {
      await trx
        .insertInto('amenities')
        .values(amenityNames.map((name) => ({ name, nameKey: normalizeSearchText(name) })))
        .onConflict((oc) => oc.column('nameKey').doNothing())
        .execute();
    }
    // Resolve ids by the normalized key, so "pool" and "Pool" map to one row.
    const amenityRows =
      amenityNames.length === 0
        ? []
        : await trx
            .selectFrom('amenities')
            .select(['id', 'nameKey'])
            .where('nameKey', 'in', amenityNames.map(normalizeSearchText))
            .execute();
    const amenityIdByKey = new Map(amenityRows.map((row) => [row.nameKey, row.id]));

    for (let start = 0; start < records.length; start += BATCH_SIZE) {
      const batch = records.slice(start, start + BATCH_SIZE);
      const ids = batch.map((record) => record.id);

      await trx
        .insertInto('facilities')
        .values(
          batch.map((record) => ({
            id: record.id,
            name: record.name,
            nameSearch: normalizeSearchText(record.name),
            address: record.address,
          })),
        )
        .onConflict((oc) =>
          oc.column('id').doUpdateSet((eb) => ({
            name: eb.ref('excluded.name'),
            nameSearch: eb.ref('excluded.nameSearch'),
            address: eb.ref('excluded.address'),
          })),
        )
        .execute();

      await trx.deleteFrom('facilityAmenities').where('facilityId', 'in', ids).execute();
      const links = batch.flatMap((record) =>
        [...new Set(record.facilities.map((name) => amenityIdByKey.get(normalizeSearchText(name))))]
          .filter((amenityId) => amenityId !== undefined)
          .map((amenityId) => ({ facilityId: record.id, amenityId })),
      );
      if (links.length > 0) await trx.insertInto('facilityAmenities').values(links).execute();
    }

    return { facilities: records.length, amenities: amenityNames.length };
  });
}
