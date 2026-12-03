import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../src/infrastructure/database/database';
import { login } from '../src/modules/auth/infrastructure/vendor/mock-auth';
import { importFacilities } from '../src/modules/facilities/infrastructure/facility-import';
import { FACILITIES } from './support/fixtures';
import { createTestApp, type TestApp } from './support/test-app';
import { createTestDatabase, type TestDatabase } from './support/test-database';

/**
 * The only test that uses the real vendored mock (slow: 0.5–2 s login + 0.1–0.5 s verify).
 * Guards the integration the fakes cannot: the mock's actual token format end to end.
 */
describe('real mock auth, end to end', () => {
  let database: TestDatabase;
  let testApp: TestApp;

  beforeAll(async () => {
    database = await createTestDatabase();
    const db = createDatabase({ url: database.url, poolMax: 1, statementTimeoutMs: 5_000 });
    await importFacilities(db, FACILITIES);
    await db.destroy();
    testApp = await createTestApp({ databaseUrl: database.url, tokenVerifier: 'real' });
  });
  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  it("a token from the mock's login() is accepted by protected routes, then served from cache", async () => {
    const { token } = await login('jane@example.com', 'secret');
    const request = () =>
      testApp.app.inject({
        method: 'GET',
        url: '/v1/facilities/facility-001',
        headers: { authorization: `Bearer ${token}` },
      });

    const first = await request();
    const started = performance.now();
    const second = await request();

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(performance.now() - started).toBeLessThan(100); // cache hit: no 100–500 ms mock delay
  });
});
