import { sql } from 'kysely';
import { z } from 'zod';
import type { Database } from '../../../infrastructure/database/database';

/** Shape of `assets/facilities.json`. Strict: unexpected fields mean the upstream contract changed. */
export const sourceFacilitySchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
    name: z.string().trim().min(1).max(200),
    address: z.string().trim().min(1).max(500),
    location: z
      .object({ latitude: z.number().min(-90).max(90), longitude: z.number().min(-180).max(180) })
      .strict(),
    facilities: z.array(z.string().trim().min(1).max(100)),
  })
  .strict();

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
        .values(amenityNames.map((name) => ({ name })))
        .onConflict((oc) => oc.column('nameKey').doNothing())
        .execute();
    }
    // Resolve ids with the same SQL normalizer the unique key uses, so "pool" and "Pool" map to one row.
    const { rows: amenityRows } = await sql<{ id: number; name: string }>`
      SELECT a.id, s.name
      FROM unnest(${amenityNames}::text[]) AS s(name)
      JOIN amenities a ON a.name_key = normalize_search_text(s.name)
    `.execute(trx);
    const amenityIdByName = new Map(amenityRows.map((row) => [row.name, row.id]));

    for (let start = 0; start < records.length; start += BATCH_SIZE) {
      const batch = records.slice(start, start + BATCH_SIZE);
      const ids = batch.map((record) => record.id);

      await trx
        .insertInto('facilities')
        .values(
          batch.map((record) => ({
            id: record.id,
            name: record.name,
            address: record.address,
            location: `SRID=4326;POINT(${record.location.longitude} ${record.location.latitude})`,
          })),
        )
        .onConflict((oc) =>
          oc.column('id').doUpdateSet((eb) => ({
            name: eb.ref('excluded.name'),
            address: eb.ref('excluded.address'),
            location: eb.ref('excluded.location'),
          })),
        )
        .execute();

      await trx.deleteFrom('facilityAmenities').where('facilityId', 'in', ids).execute();
      const links = batch.flatMap((record) =>
        [...new Set(record.facilities.map((name) => amenityIdByName.get(name)))]
          .filter((amenityId) => amenityId !== undefined)
          .map((amenityId) => ({ facilityId: record.id, amenityId })),
      );
      if (links.length > 0) await trx.insertInto('facilityAmenities').values(links).execute();
    }

    return { facilities: records.length, amenities: amenityNames.length };
  });
}
