import { describe, expect, it } from 'vitest';
import {
  eventoLogtoSchema,
  identificarSchema,
  listarAcessosSchema,
  trocarSenhaSchema,
} from './acessos.schema';

describe('acessos.schema', () => {
  it('celular: só dígitos, 10 a 13', () => {
    expect(identificarSchema.parse({ celular: '(65) 99999-0001' })).toEqual({
      celular: '65999990001',
    });
    expect(identificarSchema.safeParse({ celular: '9999' }).success).toBe(false);
    expect(identificarSchema.safeParse({ celular: '1'.repeat(14) }).success).toBe(false);
  });

  it('listagem com padrões e revelar=1', () => {
    expect(listarAcessosSchema.parse({})).toEqual({ limite: 50, offset: 0, revelar: false });
    expect(listarAcessosSchema.parse({ revelar: '1', limite: '10' })).toMatchObject({
      revelar: true,
      limite: 10,
    });
  });

  it('troca de senha e evento do Logto', () => {
    expect(trocarSenhaSchema.safeParse({ novaSenha: '' }).success).toBe(false);
    expect(eventoLogtoSchema.parse({ event: 'PostSignIn', userId: 'u1', extra: 1 })).toEqual({
      event: 'PostSignIn',
      userId: 'u1',
    });
  });
});
