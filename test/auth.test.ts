import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TOKENS } from './support/fake-token-verifier';
import { createTestApp, type TestApp } from './support/test-app';
import { createTestDatabase, type TestDatabase } from './support/test-database';

const PROTECTED_ROUTES = ['/v1/facilities?q=city', '/v1/facilities/facility-001'];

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

  it('does not expose a login route', async () => {
    const response = await testApp.app.inject({
      method: 'POST',
      url: '/v1/auth/login',
      payload: { email: 'jane@example.com', password: 'secret' },
    });

    expect(response.statusCode).toBe(404);
  });
});
