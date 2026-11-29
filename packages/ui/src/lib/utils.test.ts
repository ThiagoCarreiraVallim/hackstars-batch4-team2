import { describe, expect, it } from 'vitest';
import { cn } from './utils';

describe('cn', () => {
  it('junta classes e ignora valores falsos', () => {
    expect(cn('a', false, null, undefined, '', 'b')).toBe('a b');
  });

  it('a última classe do Tailwind vence no conflito', () => {
    expect(cn('px-2 py-1', 'px-4')).toBe('py-1 px-4');
    expect(cn('text-sm', { 'font-bold': true, hidden: false })).toBe('text-sm font-bold');
  });
});
