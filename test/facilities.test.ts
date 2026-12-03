import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../src/infrastructure/database/database';
import { importFacilities } from '../src/modules/facilities/infrastructure/facility-import';
import { authorized } from './support/fake-token-verifier';
import { FACILITIES } from './support/fixtures';
import { createTestApp, type TestApp } from './support/test-app';
import { createTestDatabase, type TestDatabase } from './support/test-database';

describe('facilities API', () => {
  let database: TestDatabase;
  let testApp: TestApp;

  beforeAll(async () => {
    database = await createTestDatabase();
    const db = createDatabase({ url: database.url, poolMax: 1, statementTimeoutMs: 5_000 });
    await importFacilities(db, FACILITIES);
    await db.destroy();
    testApp = await createTestApp({ databaseUrl: database.url });
  });
  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  const get = (url: string) => testApp.app.inject({ method: 'GET', url, headers: authorized });

  describe('GET /v1/facilities/:id', () => {
    it('returns the full details DTO', async () => {
      const response = await get('/v1/facilities/facility-001');

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        id: 'facility-001',
        name: 'City Fitness Central',
        address: '123 Market St, Sydney, NSW 2000',
        amenities: ['24/7 Access', 'Pool', 'Sauna', 'Yoga Classes'],
        location: { latitude: -33.8703, longitude: 151.208 },
      });
      expect(response.headers['cache-control']).toBe('private, max-age=300');
    });

    it('returns 404 problem+json for an unknown id', async () => {
      const response = await get('/v1/facilities/facility-404');

      expect(response.statusCode).toBe(404);
      expect(response.json()).toMatchObject({
        code: 'not_found',
        instance: '/v1/facilities/facility-404',
      });
    });

    it.each(['FACILITY-001', 'a'.repeat(65), 'facility_001', '%27%3B--'])(
      'rejects malformed id %j with 400',
      async (id) => {
        expect((await get(`/v1/facilities/${id}`)).statusCode).toBe(400);
      },
    );
  });

  describe('GET /v1/facilities (validation)', () => {
    it.each([
      ['limit=0', 'limit'],
      ['limit=101', 'limit'],
      ['limit=abc', 'limit'],
      [`q=${'x'.repeat(101)}`, 'q'],
      ['q=%20%20', 'q'],
      ['cursor=not*base64', 'cursor'],
      ['query=city', '(root)'],
      [`amenities=${Array.from({ length: 11 }, (_, i) => `a${i}`).join(',')}`, 'amenities'],
    ])('rejects ?%s with a 400 on %s', async (queryString, path) => {
      const response = await get(`/v1/facilities?${queryString}`);

      expect(response.statusCode).toBe(400);
      expect(response.json<{ errors: { path: string }[] }>().errors[0]?.path).toBe(path);
    });

    it('rejects unknown amenities instead of returning an empty page', async () => {
      const response = await get('/v1/facilities?amenities=Saunna');

      expect(response.statusCode).toBe(400);
      expect(response.json<{ errors: { message: string }[] }>().errors[0]?.message).toContain(
        'Saunna',
      );
    });
  });

  it('GET /v1/amenities lists canonical amenity names, sorted', async () => {
    const response = await get('/v1/amenities');

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      data: [
        '24/7 Access',
        'Free Weights',
        'Olympic Pool',
        'Parking',
        'Pool',
        'Sauna',
        'Yoga Classes',
      ],
    });
  });

  it('answers unknown routes with a 404 problem, not the framework default', async () => {
    const response = await get('/v1/nope');

    expect(response.statusCode).toBe(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
  });

  it('serves the OpenAPI document without auth', async () => {
    const response = await testApp.app.inject({ method: 'GET', url: '/openapi.json' });

    expect(response.statusCode).toBe(200);
    expect(response.json<{ openapi: string; paths: object }>()).toMatchObject({ openapi: '3.1.0' });
    expect(Object.keys(response.json<{ paths: object }>().paths)).toContain('/v1/facilities/{id}');
  });
});
