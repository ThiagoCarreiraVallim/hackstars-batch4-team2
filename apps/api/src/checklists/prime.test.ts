import { HttpPrimeClient } from '@frota/integrations';
import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { criarPrime } from './prime';

describe('criarPrime', () => {
  it('null sem URL; cliente HTTP com URL e token', () => {
    expect(criarPrime(configTeste())).toBeNull();
    expect(
      criarPrime(configTeste({ PRIME_API_URL: 'http://localhost:4010', PRIME_API_TOKEN: 't' })),
    ).toBeInstanceOf(HttpPrimeClient);
  });
});
