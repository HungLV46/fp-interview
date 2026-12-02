import type { Migration } from 'kysely/migration';
import * as initialSchema from './2026120301-initial-schema';

/**
 * Static registry instead of FileMigrationProvider: works identically under tsx, Vitest and
 * compiled `dist/`, and the bundle never scans the filesystem. Keys sort lexicographically.
 */
export const migrations: Readonly<Record<string, Migration>> = {
  '2026120301-initial-schema': initialSchema,
};

export const LATEST_MIGRATION = Object.keys(migrations).sort().at(-1);
