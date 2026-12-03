import { afterAll, beforeAll, describe, expect, it } from 'vitest';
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
    testApp = await createTestApp({ databaseUrl: database.url, tokenVerifier: 'real' });
  });
  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  it('a token from POST /v1/auth/login is accepted by protected routes, then served from cache', async () => {
    const login = await testApp.app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: 'jane@example.com', password: 'secret' },
    });
    expect(login.statusCode).toBe(200);
    const { accessToken, tokenType } = login.json<{ accessToken: string; tokenType: string }>();
    expect(tokenType).toBe('Bearer');

    const headers = { authorization: `Bearer ${accessToken}` };
    const first = await testApp.app.inject({ method: 'GET', url: '/v1/amenities', headers });
    const started = performance.now();
    const second = await testApp.app.inject({ method: 'GET', url: '/v1/amenities', headers });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(performance.now() - started).toBeLessThan(100); // cache hit: no 100–500 ms mock delay
  });

  it("POST /v1/auth/login with the mock's failure password returns 401", async () => {
    const response = await testApp.app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: 'jane@example.com', password: 'error' },
    });

    expect(response.statusCode).toBe(401);
  });
});
