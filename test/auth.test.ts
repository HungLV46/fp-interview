import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKENS } from './support/fake-token-verifier';
import { createTestApp, type TestApp } from './support/test-app';
import { createTestDatabase, type TestDatabase } from './support/test-database';

const PROTECTED_ROUTES = ['/v1/facilities?q=city', '/v1/facilities/facility-001', '/v1/amenities'];

describe('authentication', () => {
  let database: TestDatabase;
  let testApp: TestApp;

  beforeAll(async () => {
    database = await createTestDatabase();
    testApp = await createTestApp({ databaseUrl: database.url });
  });
  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  describe.each(PROTECTED_ROUTES)('GET %s', (url) => {
    it.each([
      ['no Authorization header', undefined, 'Bearer realm="facility-search"'],
      ['a non-Bearer scheme', 'Basic dXNlcjpwYXNz', 'Bearer realm="facility-search"'],
      ['a malformed token', 'Bearer not a token', 'error="invalid_token"'],
      ['an invalid token', `Bearer ${TOKENS.invalid}`, 'error="invalid_token"'],
      ['an expired token', `Bearer ${TOKENS.expired}`, 'The access token expired'],
    ])('rejects %s with 401 problem+json', async (_case, authorization, challenge) => {
      const response = await testApp.app.inject({
        method: 'GET',
        url,
        headers: authorization === undefined ? {} : { authorization },
      });

      expect(response.statusCode).toBe(401);
      expect(response.headers['content-type']).toContain('application/problem+json');
      expect(response.headers['www-authenticate']).toContain(challenge);
      expect(response.json()).toMatchObject({ status: 401, code: 'unauthenticated' });
    });
  });

  it('POST /v1/auth/login rejects an invalid body with 400', async () => {
    const response = await testApp.app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: 'not-an-email', password: 'x' },
    });

    expect(response.statusCode).toBe(400);
    expect(
      response.json<{ errors: { path: string }[] }>().errors.map((issue) => issue.path),
    ).toEqual(['email']);
  });

  it('POST /v1/auth/login is not mounted when the mock login is disabled', async () => {
    const { app } = await createTestApp({
      databaseUrl: database.url,
      env: { AUTH_MOCK_LOGIN_ENABLED: 'false' },
    });
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/v1/auth/login',
        payload: { email: 'jane@example.com', password: 'secret' },
      });
      expect(response.statusCode).toBe(404);
    } finally {
      await app.close();
    }
  });
});
