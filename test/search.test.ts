import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase } from '../src/infrastructure/database/database';
import {
  importFacilities,
  type SourceFacility,
} from '../src/modules/facilities/infrastructure/facility-import';
import { authorized } from './support/fake-token-verifier';
import { createTestApp, type TestApp } from './support/test-app';
import { createTestDatabase, type TestDatabase } from './support/test-database';

const facility = (id: string, name: string, amenities: string[] = []): SourceFacility => ({
  id,
  name,
  address: `${id} Test St`,
  facilities: amenities,
});

const DATA: SourceFacility[] = [
  facility('f-01', 'Benefit Club', ['Pool']), // contains "fit" mid-name: must NOT match (prefix only)
  facility('f-02', 'City Fitness', ['Pool', 'Sauna']), // word-prefix: must NOT match (prefix only)
  facility('f-03', 'Fitness First', ['Sauna']), // prefix
  facility('f-04', 'Fit', ['Pool', 'Sauna']), // exact
  facility('f-05', 'Fit Zone'), // prefix; sorts before "Fitness First" (space < letters)
  facility('f-06', 'Café Électrique Gym'),
  facility('f-07', "O'Brien's Gym"),
  facility('f-08', '100% Pure_Gym (.*+?)'),
  facility('f-09', 'Gym 😀 Palace'),
  ...Array.from({ length: 25 }, (_, i) =>
    facility(`bulk-${String(i).padStart(2, '0')}`, `Bulk Gym ${String(i).padStart(2, '0')}`),
  ),
];

const normalizesToNothing = (q: string) => !/[\p{L}\p{N}]/u.test(q);

describe('GET /v1/facilities (search)', () => {
  let database: TestDatabase;
  let testApp: TestApp;

  beforeAll(async () => {
    database = await createTestDatabase();
    const db = createDatabase({ url: database.url, poolMax: 1, statementTimeoutMs: 5_000 });
    await importFacilities(db, DATA);
    await db.destroy();
    testApp = await createTestApp({ databaseUrl: database.url });
  });
  afterAll(async () => {
    await testApp.app.close();
    await database.drop();
  });

  interface Page {
    data: { id: string; name: string }[];
    page: { limit: number; nextCursor: string | null; hasMore: boolean };
  }
  const search = async (qs: string) => {
    const response = await testApp.app.inject({
      method: 'GET',
      url: `/v1/facilities?${qs}`,
      headers: authorized,
    });
    return { status: response.statusCode, body: response.json<Page>() };
  };
  const ids = (page: Page) => page.data.map((f) => f.id);

  it('matches by prefix only, ordered by name', async () => {
    const { status, body } = await search('q=fit');

    expect(status).toBe(200);
    expect(ids(body)).toEqual(['f-04', 'f-05', 'f-03']);
  });

  it('does not match inside a name or on a later word', async () => {
    expect(ids((await search('q=fitness')).body)).toEqual(['f-03']);
    expect(ids((await search('q=club')).body)).toEqual([]);
    expect(ids((await search('q=enefit')).body)).toEqual([]);
  });

  it('is case-insensitive and ignores surrounding punctuation in the query', async () => {
    expect(ids((await search('q=%20CITY%20')).body)).toEqual(['f-02']);
    expect(ids((await search('q=city-fit')).body)).toEqual(['f-02']);
    expect(ids((await search('q=city+++fit')).body)).toEqual(['f-02']);
  });

  it('is accent-insensitive in both directions', async () => {
    expect(ids((await search('q=cafe%20electrique')).body)).toEqual(['f-06']);
    expect(ids((await search(`q=${encodeURIComponent('CAFÉ')}`)).body)).toEqual(['f-06']);
  });

  it('ignores apostrophes', async () => {
    expect(ids((await search('q=obriens')).body)).toEqual(['f-07']);
  });

  it.each(['.*', '%', '_', '\\', '(.*+?)', "'; DROP TABLE facilities;--", '100%'])(
    'treats %j as literal text, not a pattern',
    async (q) => {
      const { status, body } = await search(`q=${encodeURIComponent(q)}`);

      expect(status).toBe(200);
      expect(body.data.length).toBeLessThanOrEqual(1);
      if (normalizesToNothing(q)) expect(body.data).toEqual([]);
    },
  );

  it('matches the literal text of names containing metacharacters', async () => {
    expect(ids((await search('q=100%25%20pure')).body)).toEqual(['f-08']);
  });

  it('handles emoji and very long queries without error', async () => {
    expect((await search(`q=${encodeURIComponent('😀')}`)).status).toBe(200);
    expect((await search(`q=${'a'.repeat(100)}`)).body.data).toEqual([]);
  });

  it('returns no results for a query that matches nothing', async () => {
    const { body } = await search('q=zzzz');

    expect(body).toEqual({ data: [], page: { limit: 20, nextCursor: null, hasMore: false } });
  });

  it('browses everything by name when there is no query', async () => {
    const { body } = await search('limit=100');
    const names = body.data.map((f) => f.name);

    expect(names).toHaveLength(DATA.length);
    expect(body.page.hasMore).toBe(false);
  });

  describe('amenities', () => {
    it('applies OR semantics, case-insensitively', async () => {
      expect(ids((await search('q=fit&amenities=pool,sauna')).body).sort()).toEqual([
        'f-03',
        'f-04',
      ]);
      expect(ids((await search('q=fit&amenities=Sauna&amenities=Pool')).body).sort()).toEqual([
        'f-03',
        'f-04',
      ]);
      expect(ids((await search('q=fit&amenities=Pool')).body)).toEqual(['f-04']);
    });

    it('filters without a query', async () => {
      expect(ids((await search('amenities=Pool')).body).sort()).toEqual(['f-01', 'f-02', 'f-04']);
    });

    it('ignores duplicate amenities', async () => {
      expect(ids((await search('amenities=Sauna,sauna,SAUNA')).body).sort()).toEqual([
        'f-02',
        'f-03',
        'f-04',
      ]);
    });
  });

  describe('pagination', () => {
    async function walk(qs: string, limit: number): Promise<string[]> {
      const seen: string[] = [];
      let cursor: string | null = null;
      for (let guard = 0; guard < 100; guard++) {
        const { status, body } = await search(
          `${qs}&limit=${limit}${cursor === null ? '' : `&cursor=${cursor}`}`,
        );
        expect(status).toBe(200);
        expect(body.data.length).toBeLessThanOrEqual(limit);
        seen.push(...ids(body));
        expect(body.page.hasMore).toBe(body.page.nextCursor !== null);
        cursor = body.page.nextCursor;
        if (cursor === null) return seen;
      }
      throw new Error('pagination did not terminate');
    }

    it.each([1, 2, 3, 7])('pages with limit %i concatenate to the full result', async (limit) => {
      const full = ids((await search('q=bulk&limit=100')).body);

      const paged = await walk('q=bulk', limit);

      expect(paged).toEqual(full);
      expect(new Set(paged).size).toBe(paged.length);
    });

    it('never skips or repeats with one item per page', async () => {
      const full = ids((await search('q=fit&limit=100')).body);

      expect(await walk('q=fit', 1)).toEqual(full);
    });

    it('pages through browse mode', async () => {
      const full = ids((await search('limit=100')).body);

      expect(await walk('', 4)).toEqual(full);
    });

    it('has no cursor when the last page is exactly full', async () => {
      const { body } = await search('q=fit&limit=3');

      expect(body.page).toEqual({ limit: 3, nextCursor: null, hasMore: false });
    });

    it('rejects a cursor replayed against a different query or amenities', async () => {
      const first = (await search('q=bulk&limit=2')).body.page.nextCursor;

      expect((await search(`q=fit&cursor=${first}`)).status).toBe(400);
      expect((await search(`q=bulk&amenities=Pool&cursor=${first}`)).status).toBe(400);
      expect((await search(`cursor=${first}`)).status).toBe(400);
    });

    it('accepts a cursor when the query differs only by normalization', async () => {
      const first = (await search('q=bulk&limit=2')).body.page.nextCursor;

      expect((await search(`q=%20BULK%20&limit=2&cursor=${first}`)).status).toBe(200);
    });

    it.each([
      ['garbage', 'abc'],
      ['not json', Buffer.from('nope').toString('base64url')],
      ['wrong shape', Buffer.from('{"f":1}').toString('base64url')],
      ['empty object', Buffer.from('{}').toString('base64url')],
    ])('rejects a tampered cursor (%s) with 400', async (_label, cursor) => {
      const { status } = await search(`q=bulk&cursor=${cursor}`);

      expect(status).toBe(400);
    });
  });
});
