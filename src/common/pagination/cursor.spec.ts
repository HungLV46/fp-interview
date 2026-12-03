import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ValidationError } from '../errors/domain-errors';
import { assertCursorMatches, decodeCursor, encodeCursor, queryFingerprint } from './cursor';

const keysetSchema = z
  .object({ f: z.string(), rank: z.number().int(), name: z.string(), id: z.string() })
  .strict();

describe('cursor', () => {
  it('round-trips any valid keyset payload', () => {
    fc.assert(
      fc.property(
        fc.record({ f: fc.string(), rank: fc.integer(), name: fc.string(), id: fc.string() }),
        (payload) => {
          expect(decodeCursor(encodeCursor(payload), keysetSchema)).toEqual(payload);
        },
      ),
    );
  });

  it('produces URL-safe output', () => {
    expect(encodeCursor({ name: 'Ünïcødé & ?/+' })).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it.each([
    ['garbage', '!!!'],
    ['non-JSON base64', Buffer.from('not json').toString('base64url')],
    ['wrong shape', encodeCursor({ rank: 'one' })],
    ['extra fields', encodeCursor({ f: 'x', rank: 1, name: 'a', id: 'b', admin: true })],
  ])('rejects a tampered cursor: %s', (_case, cursor) => {
    expect(() => decodeCursor(cursor, keysetSchema)).toThrow(ValidationError);
  });

  it('binds cursors to the query they were issued for', () => {
    const fingerprint = queryFingerprint(['city', ['Pool']]);

    expect(queryFingerprint(['city', ['Pool']])).toBe(fingerprint);
    expect(queryFingerprint(['city', ['Sauna']])).not.toBe(fingerprint);
    expect(() => {
      assertCursorMatches(fingerprint, queryFingerprint(['gym', []]));
    }).toThrow(ValidationError);
  });
});
