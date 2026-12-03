import { describe, expect, it } from 'vitest';
import { resolveRequestId } from './request-id';

const UUID = /^[0-9a-f-]{36}$/;

describe('resolveRequestId', () => {
  it('honors a safe upstream id', () => {
    expect(resolveRequestId('abc-123_DEF.4')).toBe('abc-123_DEF.4');
  });

  it('uses the first value when the header is repeated', () => {
    expect(resolveRequestId(['first', 'second'])).toBe('first');
  });

  it.each([undefined, '', 'has space', 'x'.repeat(129), 'inject\nnewline', '<script>'])(
    'generates a new id for unsafe input %j',
    (incoming) => {
      expect(resolveRequestId(incoming)).toMatch(UUID);
    },
  );
});
