import { describe, expect, it } from 'vitest';
import { atualizarSchema, criarSchema } from './usuario.controller';

describe('schemas de usuário', () => {
  const base = { username: 'ana_1', nome: ' Ana ', senha: 'senha-forte-1' };
  it('aceita criação mínima e assume papéis vazios', () => {
    expect(criarSchema.parse(base)).toMatchObject({ nome: 'Ana', papeis: [] });
  });
  it.each([
    [{ ...base, username: '1ana' }],
    [{ ...base, senha: 'curta' }],
    [{ ...base, email: 'nao-e-email' }],
    [{ ...base, papeis: ['root'] }],
    [{ ...base, nome: '  ' }],
  ])('rejeita criação inválida %#', (dados) => {
    expect(criarSchema.safeParse(dados).success).toBe(false);
  });
  it('atualização aceita campos parciais e e-mail nulo', () => {
    expect(atualizarSchema.parse({ email: null, suspenso: false })).toEqual({
      email: null,
      suspenso: false,
    });
    expect(atualizarSchema.safeParse({ papeis: ['x'] }).success).toBe(false);
  });
});
