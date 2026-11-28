import { describe, expect, it } from 'vitest';
import { SERVICO, type Autenticado } from '../auth/usuario-atual';
import { podeVerDadosPessoais, revelarDadosPessoais } from './dados-pessoais';

const pessoa = (extra: Partial<Autenticado>): Autenticado => ({
  ...SERVICO,
  tipo: 'pessoa',
  logtoId: 'sub-1',
  papeis: [],
  escopos: [],
  ...extra,
});

describe('dados pessoais sem máscara (R1)', () => {
  it('só pessoa com o escopo, pelo token ou pelo papel', () => {
    expect(podeVerDadosPessoais(pessoa({ escopos: ['dados_pessoais:ler'] }))).toBe(true);
    expect(podeVerDadosPessoais(pessoa({ papeis: ['gestao_frota'] }))).toBe(true);
    expect(podeVerDadosPessoais(pessoa({ papeis: ['gestor_filial'] }))).toBe(false);
    expect(podeVerDadosPessoais(SERVICO)).toBe(false);
  });

  it('revela só quando pediu e pode', () => {
    const gestor = pessoa({ papeis: ['gestao_frota'] });
    expect(revelarDadosPessoais(gestor, false)).toBe(false);
    expect(revelarDadosPessoais(gestor, true)).toBe(true);
    expect(revelarDadosPessoais(pessoa({ papeis: ['condutor'] }), true)).toBe(false);
  });
});
