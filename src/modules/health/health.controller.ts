import { Controller, Get, Header, Inject, Res, VERSION_NEUTRAL } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { sql } from 'kysely';
import { APP_CONFIG, type AppConfig } from '../../config/app-config';
import { Database } from '../../infrastructure/database/database';
import { LATEST_MIGRATION } from '../../infrastructure/database/migrations';
import { Public } from '../auth/http/public.decorator';
import type { Liveness, Readiness } from './health.schemas';
import { ShutdownState } from './shutdown-state';

const READINESS_DB_TIMEOUT_MS = 1_000;

/**
 * Unversioned on purpose: probes and load balancers hard-code these paths, and health describes the
 * process, not an API version. Public and unthrottled so probes never fail because of auth or limits;
 * in production they are reachable only from inside the cluster.
 */
@Public()
@SkipThrottle()
@Controller({ path: 'health', version: VERSION_NEUTRAL })
export class HealthController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly db: Database,
    private readonly shutdown: ShutdownState,
  ) {}

  /** Is the process alive? Deliberately checks no dependencies: a DB outage must not restart pods. */
  @Get('live')
  @Header('Cache-Control', 'no-store')
  live(): Liveness {
    return {
      status: 'ok',
      version: this.config.build.version,
      commit: this.config.build.commit,
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }

  /** Can this replica serve traffic? DB reachable and migrated to the version this build expects. */
  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready(@Res({ passthrough: true }) reply: FastifyReply): Promise<Readiness> {
    if (this.shutdown.isDraining) {
      void reply.status(503);
      return { status: 'draining', checks: { database: 'skipped' } };
    }
    const database = await this.checkDatabase();
    if (database !== 'up') void reply.status(503);
    return { status: database === 'up' ? 'ok' : 'unavailable', checks: { database } };
  }

  private async checkDatabase(): Promise<Readiness['checks']['database']> {
    const query = sql<{ name: string }>`SELECT max(name) AS name FROM kysely_migration`.execute(
      this.db,
    );
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => {
        reject(new Error('readiness timeout'));
      }, READINESS_DB_TIMEOUT_MS).unref(),
    );
    try {
      const { rows } = await Promise.race([query, timeout]);
      return rows[0]?.name === LATEST_MIGRATION ? 'up' : 'outdated_schema';
    } catch {
      return 'down';
    }
  }
}
