import { describe, expect, it } from 'vitest';
import { HttpError } from './errors';

describe('HttpError', () => {
  it('guarda status e mensagem', () => {
    const e = new HttpError(404, 'x');
    expect(e).toMatchObject({ status: 404, message: 'x' });
    expect(e).toBeInstanceOf(Error);
  });
});
