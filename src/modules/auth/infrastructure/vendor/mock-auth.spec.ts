import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('vendored mock auth', () => {
  it('is the challenge file verbatim, below a single @ts-nocheck header line', () => {
    const [header, ...rest] = read('src/modules/auth/infrastructure/vendor/mock-auth.ts').split(
      '\n',
    );

    expect(header).toMatch(/^\/\/ @ts-nocheck/);
    expect(rest.join('\n')).toBe(read('fp-web-challenge/facility-search-api/assets/auth.ts'));
  });
});
