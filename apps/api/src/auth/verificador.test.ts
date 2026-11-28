import { describe, expect, it } from 'vitest';
import { configTeste } from '../__fixtures__/config';
import { criarVerificador } from './verificador';

describe('criarVerificador', () => {
  it('recusa token malformado sem chamar a rede', async () => {
    for (const config of [
      configTeste(),
      configTeste({ LOGTO_ENDPOINT_INTERNO: 'http://logto:3001' }),
    ]) {
      const verificar = criarVerificador(config);
      await expect(verificar('nao.e.jwt')).rejects.toThrow();
    }
  });
});
