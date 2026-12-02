import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { normalizeSearchText } from './search-text';

describe('normalizeSearchText', () => {
  it.each([
    ['City Fitness Central', 'city fitness central'],
    ['Suburban Strength & Co', 'suburban strength co'],
    ['Café Électrique Gym', 'cafe electrique gym'],
    ["Gold's Gym", 'golds gym'],
    ['O’Brien’s', 'obriens'],
    ['  24/7  Access ', '24 7 access'],
    ['100% Pure_Gym (.*+?)', '100 pure gym'],
    ['Straße Æsir Łódź', 'strasse aesir lodz'],
    ['Gym 😀 Palace', 'gym palace'],
    ['%_\\.*', ''],
    ['', ''],
  ])('normalizes %j to %j', (input, expected) => {
    expect(normalizeSearchText(input)).toBe(expected);
  });

  it('is idempotent and only emits lowercase letters/digits separated by single spaces', () => {
    fc.assert(
      fc.property(fc.string({ unit: 'binary' }), (input) => {
        const once = normalizeSearchText(input);
        expect(normalizeSearchText(once)).toBe(once);
        expect(once).toMatch(/^([\p{L}\p{N}]+( [\p{L}\p{N}]+)*)?$/u);
      }),
    );
  });
});
