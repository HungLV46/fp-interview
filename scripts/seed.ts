/**
 * Loads facilities into Postgres. Idempotent (upsert), all-or-nothing.
 *   pnpm db:seed                                    # the 100 sample records
 *   pnpm db:seed --file data/generated/facilities-100000.json
 */
import { readFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { loadConfig } from '../src/config/app-config';
import { createDatabase } from '../src/infrastructure/database/database';
import {
  importFacilities,
  sourceFacilitySchema,
} from '../src/modules/facilities/infrastructure/facility-import';

const DEFAULT_FILE = 'fp-web-challenge/facility-search-api/assets/facilities.json';

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { file: { type: 'string', default: DEFAULT_FILE } } });
  const config = loadConfig(process.env);

  const parsed = z
    .array(sourceFacilitySchema)
    .safeParse(JSON.parse(await readFile(values.file, 'utf8')));
  if (!parsed.success) {
    // Fail the whole seed: a curated dataset with bad rows is an upstream bug to fix, not to skip.
    console.error(`Invalid data in ${values.file}:\n${z.prettifyError(parsed.error)}`);
    process.exitCode = 1;
    return;
  }

  const db = createDatabase({
    ...config.database,
    statementTimeoutMs: 600_000,
    applicationName: 'facility-seed',
  });
  try {
    const started = performance.now();
    const result = await importFacilities(db, parsed.data);
    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    console.log(
      `Imported ${result.facilities} facilities, ${result.amenities} amenities from ${values.file} in ${seconds}s`,
    );
  } finally {
    await db.destroy();
  }
}

void main();
