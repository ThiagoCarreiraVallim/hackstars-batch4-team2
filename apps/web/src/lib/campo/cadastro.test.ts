import { describe, expect, it } from 'vitest';
import { AGORA, apiFalsa, telefone, veiculo } from './__fixtures__/campo';
import {
  carregarCadastro,
  exibirCnh,
  exibirCpf,
  exibirTelefones,
  mesAno,
  seloCnh,
} from './cadastro';
import { carregarContextoCampo, type ContextoOk } from './contexto';

describe('cadastro (sempre mascarado)', () => {
  it('CPF e CNH nunca completos', () => {
    expect(exibirCpf('123.456.789-09')).toBe('***.456.789-**');
    expect(exibirCpf('***.456.789-**')).toBe('***.456.789-**');
    expect(exibirCpf(null)).toBe('sem CPF');
    expect(exibirCnh('12345678901')).toBe('*******8901');
    expect(exibirCnh('*******8901')).toBe('*******8901');
    expect(exibirCnh(null)).toBe('sem CNH');
  });

  it('selo da CNH pela regra de vencimentos', () => {
    expect(seloCnh('2027-01-01', AGORA)).toEqual({ rotulo: 'Cadastrada', tom: 'ok' });
    expect(seloCnh('2025-12-06', AGORA)).toEqual({ rotulo: 'Vence em 10 dias', tom: 'atencao' });
    expect(seloCnh('2025-11-27', AGORA).rotulo).toBe('Vence em 1 dia');
    expect(seloCnh('2025-11-26', AGORA).rotulo).toBe('Vence hoje');
    expect(seloCnh('2025-01-01', AGORA)).toEqual({ rotulo: 'Vencida', tom: 'critico' });
    expect(seloCnh(null, AGORA).rotulo).toBe('Sem validade');
    expect(mesAno('2026-03-10')).toBe('03/2026');
    expect(mesAno(null)).toBeNull();
  });

  it('telefones mascarados, o principal primeiro', () => {
    // a API já manda mascarado para a sessão da pessoa (#100)
    expect(exibirTelefones([{ id: 'x', telefone: '(65) •••••-0003', principal: true }])).toEqual([
      { id: 'x', mascarado: '(65) •••••-0003', principal: true },
    ]);
    expect(exibirTelefones([telefone(2), telefone(1, true)])).toEqual([
      { id: telefone(1).id, mascarado: '(65) •••••-0001', principal: true },
      { id: telefone(2).id, mascarado: '(65) •••••-0002', principal: false },
    ]);
  });

  it('carrega o cadastro; telefone ou CRLV com erro não derrubam o card', async () => {
    const ctx = (await carregarContextoCampo({ api: apiFalsa() })) as ContextoOk;
    const c = await carregarCadastro(apiFalsa(), ctx, AGORA);
    expect(c).toMatchObject({
      nome: 'Ana Teste Exemplo',
      departamento: 'Serviços',
      filial: 'Cidade Teste',
      cpf: '***.456.789-**',
      cnhValidade: '03/2026',
      veiculos: ['TST-1A23 · Picape Teste'],
      crlv: { liberado: true },
    });
    const falha = apiFalsa({
      telefones: async () => {
        throw new Error('x');
      },
    });
    const semVeiculo = { ...ctx, veiculoAtual: null, filial: null, veiculos: [] };
    const c2 = await carregarCadastro(falha, semVeiculo, AGORA);
    expect(c2.telefones).toBeNull();
    expect(c2.crlv).toBeNull();
    expect(c2.filial).toBe('Cidade Teste');
    const erro = apiFalsa({
      condutor: async () => {
        throw new Error('caiu');
      },
    });
    await expect(
      carregarCadastro(erro, { ...ctx, veiculoAtual: { ...veiculo, situacao: null } }, AGORA),
    ).rejects.toThrow('caiu');
  });
});
