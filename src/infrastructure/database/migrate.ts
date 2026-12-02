import type { Kysely } from 'kysely';
import { type MigrationResultSet, NO_MIGRATIONS } from 'kysely/migration';
import pino from 'pino';
import { loadConfig } from '../../config/app-config';
import { createDatabase } from './database';
import { createMigrator } from './migrator';

/**
 * Migration entrypoint, compiled into the runtime image so the exact same artifact that serves
 * traffic also migrates (run as a one-shot job / init container before rollout, never on app boot:
 * N replicas racing to migrate is a classic outage).
 *
 *   latest  (default) apply all pending migrations
 *   down    revert the most recent migration (local recovery; production rolls forward instead)
 *   status  list migrations and whether each is applied
 *   reset   revert everything, then re-apply (refused when NODE_ENV=production)
 */
const COMMANDS = ['latest', 'down', 'status', 'reset'] as const;
type Command = (typeof COMMANDS)[number];

function parseCommand(argument: string | undefined): Command {
  const command = argument ?? 'latest';
  if (!(COMMANDS as readonly string[]).includes(command)) {
    throw new Error(`Unknown command '${command}'. Use one of: ${COMMANDS.join(', ')}`);
  }
  return command as Command;
}

async function main(): Promise<void> {
  const command = parseCommand(process.argv[2]);
  const config = loadConfig(process.env);
  const logger = pino({ level: config.log.level });

  if (command === 'reset' && config.env === 'production') {
    logger.fatal('refusing to reset a production database');
    process.exitCode = 1;
    return;
  }

  const db = createDatabase({ ...config.database, applicationName: 'facility-search-migrate' });
  const migrator = createMigrator(db as Kysely<unknown>);

  const report = ({ error, results = [] }: MigrationResultSet): boolean => {
    for (const result of results) {
      logger.info(
        { migration: result.migrationName, direction: result.direction, status: result.status },
        'migration',
      );
    }
    if (error !== undefined) {
      logger.fatal({ err: error }, 'migration failed');
      return false;
    }
    logger.info(
      { applied: results.length },
      results.length === 0 ? 'nothing to migrate' : 'migrations applied',
    );
    return true;
  };

  try {
    switch (command) {
      case 'latest':
        if (!report(await migrator.migrateToLatest())) process.exitCode = 1;
        break;
      case 'down':
        if (!report(await migrator.migrateDown())) process.exitCode = 1;
        break;
      case 'reset':
        if (
          !report(await migrator.migrateTo(NO_MIGRATIONS)) ||
          !report(await migrator.migrateToLatest())
        ) {
          process.exitCode = 1;
        }
        break;
      case 'status':
        for (const migration of await migrator.getMigrations()) {
          logger.info(
            { migration: migration.name, executedAt: migration.executedAt ?? null },
            migration.executedAt === undefined ? 'pending' : 'applied',
          );
        }
        break;
    }
  } finally {
    await db.destroy();
  }
}

main().catch((error: unknown) => {
  pino().fatal({ err: error }, 'migrate failed');
  process.exitCode = 1;
});
