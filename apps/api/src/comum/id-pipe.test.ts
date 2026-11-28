import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { idPipe } from './id-pipe';

describe('idPipe', () => {
  it('aceita UUID e recusa o resto', () => {
    const id = 'c0000000-0000-4000-8000-000000000001';
    expect(idPipe.transform(id)).toBe(id);
    expect(() => idPipe.transform('x')).toThrow(BadRequestException);
  });
});
