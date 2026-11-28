import { describe, expect, it } from 'vitest';
import { cx } from './cx';

describe('cx', () => {
  it('junta classes e ignora valores falsos', () => {
    expect(cx('a', false, null, undefined, '', 'b')).toBe('a b');
  });
});
