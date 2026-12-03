import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { configureApp, createFastifyAdapter } from '../../src/app.factory';
import { AppModule } from '../../src/app.module';
import { type AppConfig, loadConfig } from '../../src/config/app-config';
import { TokenVerifier } from '../../src/modules/auth/domain/token-verifier';
import { FakeTokenVerifier } from './fake-token-verifier';

export interface TestAppOptions {
  readonly databaseUrl: string;
  readonly env?: Readonly<Record<string, string>>;
  /** Defaults to FakeTokenVerifier; `'real'` keeps the production wiring (vendored mock + cache). */
  readonly tokenVerifier?: TokenVerifier | 'real';
}

export interface TestApp {
  readonly app: NestFastifyApplication;
  readonly config: AppConfig;
}

/**
 * Builds the real app (same module graph, plugins and filters as production) with only the
 * TokenVerifier swapped. Requests go through `app.inject()`: in-process, no port, no network.
 */
export async function createTestApp(options: TestAppOptions): Promise<TestApp> {
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: options.databaseUrl,
    AUTH_MOCK_LOGIN_ENABLED: 'true',
    ...options.env,
  });

  const builder = Test.createTestingModule({ imports: [AppModule.register(config)] });
  if (options.tokenVerifier !== 'real') {
    builder
      .overrideProvider(TokenVerifier)
      .useValue(options.tokenVerifier ?? new FakeTokenVerifier());
  }
  const moduleRef = await builder.compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(config),
    {
      logger: false,
    },
  );
  await configureApp(app, config);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return { app, config };
}
