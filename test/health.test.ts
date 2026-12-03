import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestApp, type TestApp } from './support/test-app';
import { createTestDatabase, type TestDatabase } from './support/test-database';

describe('health', () => {
  let database: TestDatabase;
  let testApp: TestApp;

  beforeAll(async () => {
    database = await createTestDatabase();
    testApp = await createTestApp({
      databaseUrl: database.url,
      env: { APP_VERSION: '1.2.3', GIT_COMMIT: 'abc123' },
    });
  });
  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  it('GET /health/live reports the build, without auth', async () => {
    const response = await testApp.app.inject({ method: 'GET', url: '/health/live' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ status: 'ok', version: '1.2.3', commit: 'abc123' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('GET /health/ready is ready once the database is migrated', async () => {
    const response = await testApp.app.inject({ method: 'GET', url: '/health/ready' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', checks: { database: 'up' } });
  });

  it('is not versioned', async () => {
    expect((await testApp.app.inject({ method: 'GET', url: '/v1/health/live' })).statusCode).toBe(
      404,
    );
  });

  it('echoes a safe upstream request id and sets security headers', async () => {
    const response = await testApp.app.inject({
      method: 'GET',
      url: '/health/live',
      headers: { 'x-request-id': 'lb-trace-42' },
    });

    expect(response.headers['x-request-id']).toBe('lb-trace-42');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toContain("default-src 'none'");
  });
});

describe('health when the database is unreachable', () => {
  it('GET /health/ready returns 503 while liveness stays 200', async () => {
    const { app } = await createTestApp({
      databaseUrl: 'postgres://nobody:nothing@127.0.0.1:1/none',
    });
    try {
      const ready = await app.inject({ method: 'GET', url: '/health/ready' });
      const live = await app.inject({ method: 'GET', url: '/health/live' });

      expect(ready.statusCode).toBe(503);
      expect(ready.json()).toEqual({ status: 'unavailable', checks: { database: 'down' } });
      expect(live.statusCode).toBe(200);
    } finally {
      await app.close();
    }
  });
});

describe('API docs', () => {
  it('GET /docs renders the reference UI with its own CSP and the standard headers', async () => {
    const database = await createTestDatabase();
    const { app } = await createTestApp({ databaseUrl: database.url });
    try {
      const response = await app.inject({ method: 'GET', url: '/docs' });

      expect(response.statusCode).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.headers['content-security-policy']).toContain('cdn.jsdelivr.net');
      expect(response.headers['x-request-id']).toBeDefined();
    } finally {
      await app.close();
      await database.drop();
    }
  });
});
