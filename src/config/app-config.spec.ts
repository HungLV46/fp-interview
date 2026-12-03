import { describe, expect, it } from 'vitest';
import { InvalidConfigError, loadConfig } from './app-config';

const minimalEnv = { DATABASE_URL: 'postgres://u:p@localhost:5432/db' };

describe('loadConfig', () => {
  it('applies safe defaults for everything except the database URL', () => {
    const config = loadConfig(minimalEnv);

    expect(config.server.port).toBe(3000);
    expect(config.auth.mockLoginEnabled).toBe(false);
    expect(config.search).toEqual({ defaultLimit: 20, maxLimit: 100 });
    expect(config.server.corsOrigins).toEqual([]);
  });

  it('parses comma-separated CORS origins', () => {
    const config = loadConfig({ ...minimalEnv, CORS_ORIGINS: 'https://a.test, https://b.test,' });

    expect(config.server.corsOrigins).toEqual(['https://a.test', 'https://b.test']);
  });

  it.each([
    ['missing DATABASE_URL', {}],
    ['non-postgres DATABASE_URL', { DATABASE_URL: 'mysql://localhost/db' }],
    ['out-of-range PORT', { ...minimalEnv, PORT: '70000' }],
    [
      'default limit above max',
      { ...minimalEnv, SEARCH_DEFAULT_LIMIT: '50', SEARCH_MAX_LIMIT: '10' },
    ],
    ['non-boolean flag', { ...minimalEnv, DOCS_ENABLED: 'yes' }],
  ])('fails fast on %s', (_case, env) => {
    expect(() => loadConfig(env)).toThrow(InvalidConfigError);
  });
});
