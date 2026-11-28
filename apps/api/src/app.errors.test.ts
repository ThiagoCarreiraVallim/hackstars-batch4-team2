import { describe, expect, it } from 'vitest';
import { errorHandler } from './app';
import { HttpError } from './lib/errors';

function fakeRes() {
  const res = {
    code: 0,
    body: undefined as unknown,
    status(c: number) {
      res.code = c;
      return res;
    },
    json(b: unknown) {
      res.body = b;
      return res;
    },
  };
  return res;
}

describe('errorHandler', () => {
  it('converte HttpError no status dele', () => {
    const res = fakeRes();
    errorHandler(new HttpError(404, 'x'), {} as never, res as never, () => {});
    expect(res).toMatchObject({ code: 404, body: { erro: 'x' } });
  });
  it('responde 500 para erro desconhecido', () => {
    const res = fakeRes();
    errorHandler(new Error('boom'), {} as never, res as never, () => {});
    expect(res.code).toBe(500);
  });
});
