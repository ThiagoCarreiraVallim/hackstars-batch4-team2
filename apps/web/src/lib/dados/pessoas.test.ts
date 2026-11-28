import { describe, expect, it } from 'vitest';
import {
  formatarTelefone,
  lerPessoa,
  mascararTelefone,
  obterPessoa,
  pessoaRespostaSchema,
  respostaPessoa,
  type PessoaResposta,
} from './pessoas';
import { obterFicha360 } from './veiculos';

const idJoao = async () => (await obterFicha360('QBX4F21'))!.condutorId!;

const base = (telefones: PessoaResposta['telefones']): PessoaResposta => ({
  id: 'p1',
  nome: 'Fulano',
  filial: 'Sinop',
  papel: 'Condutor',
  cpf: '12345678901',
  cnh: '10987654321',
  cnh_validade: '2029-01-01',
  telefones,
  veiculo_atual: null,
  simulado: true,
});

describe('ficha da pessoa (mock)', () => {
  it('formata e mascara telefone', () => {
    expect(formatarTelefone('+5566999124821')).toBe('(66) 99912-4821');
    expect(mascararTelefone('+5566999124821')).toBe('(66) 9••••-4821');
  });

  it('João tem dois telefones, o principal primeiro; mascarados sem permissão', async () => {
    const p = (await obterPessoa(await idJoao()))!;
    expect(p.nome).toBe('João Pereira');
    expect(p.veiculoAtual).toBe('QBX4F21');
    expect(p.telefones).toHaveLength(2);
    expect(p.telefones[0]).toMatchObject({ principal: true, numero: '(66) 9••••-4821' });
    expect(p.telefones.filter((t) => t.principal)).toHaveLength(1);
    expect(p.cpf).not.toMatch(/^\d{11}$/);
    expect(p.dadosVisiveis).toBe(false);
  });

  it('com dados_pessoais:ler mostra telefone, CPF e CNH completos', async () => {
    const p = (await obterPessoa(await idJoao(), { verDadosPessoais: true }))!;
    expect(p.telefones[0]!.numero).toBe('(66) 99912-4821');
    expect(p.cpf).toMatch(/^\d{11}$/);
  });

  it('resposta da API em snake_case e no contrato; pessoa inexistente é null', async () => {
    const r = (await respostaPessoa(await idJoao()))!;
    expect(r).toHaveProperty('cnh_validade');
    expect(pessoaRespostaSchema.safeParse(r).success).toBe(true);
    expect(await obterPessoa('nao-existe')).toBeNull();
  });

  it('exige um único telefone principal e números válidos', () => {
    const t = (numero: string, principal: boolean) => ({
      numero,
      rotulo: 'Celular',
      principal,
      whatsapp: true,
    });
    expect(() => lerPessoa(base([]), false)).toThrow();
    expect(() => lerPessoa(base([t('+5566999124821', false)]), false)).toThrow();
    expect(() =>
      lerPessoa(base([t('+5566999124821', true), t('+5566984410377', true)]), false),
    ).toThrow();
    expect(() => lerPessoa(base([t('66999124821', true)]), false)).toThrow();
    const ok = lerPessoa(base([t('+5566984410377', false), t('+5566999124821', true)]), true);
    expect(ok.telefones[0]!.numero).toBe('(66) 99912-4821');
  });
});
