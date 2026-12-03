import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import pino from 'pino';
import { configureApp, createFastifyAdapter } from './app.factory';
import { AppModule } from './app.module';
import { loadConfig } from './config/app-config';

// Used only before Nest's logger exists and for process-level failures.
const processLogger = pino({ base: { service: 'facility-search-api' } });

/** A crashed invariant leaves the process in an unknown state: log, then let the orchestrator restart us. */
function exitOnFatal(event: string) {
  return (error: unknown) => {
    processLogger.fatal({ err: error }, event);
    process.exit(1);
  };
}
process.on('unhandledRejection', exitOnFatal('unhandledRejection'));
process.on('uncaughtException', exitOnFatal('uncaughtException'));

async function bootstrap(): Promise<void> {
  const config = loadConfig(process.env); // throws on invalid env: fail fast, before binding a port

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule.register(config),
    createFastifyAdapter(config),
    { bufferLogs: true },
  );
  await configureApp(app, config);

  // SIGTERM → readiness 503 → stop accepting → drain in-flight → close DB pool → exit.
  app.enableShutdownHooks(['SIGTERM', 'SIGINT']);
  for (const signal of ['SIGTERM', 'SIGINT'] as const) {
    process.once(signal, () => {
      setTimeout(() => {
        processLogger.error(
          { signal, timeoutMs: config.server.shutdownTimeoutMs },
          'graceful shutdown timed out',
        );
        process.exit(1);
      }, config.server.shutdownTimeoutMs).unref();
    });
  }

  await app.listen({ host: config.server.host, port: config.server.port });
}

bootstrap().catch(exitOnFatal('bootstrap failed'));
