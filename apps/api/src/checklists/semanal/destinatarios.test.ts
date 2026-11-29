import { describe, expect, it } from 'vitest';
import {
  gestoresDoVeiculo,
  idEvento,
  interseccao,
  montarNotificacoes,
  semRepetir,
  usuariosDoVeiculo,
} from './destinatarios';

// Pessoas simuladas.
const joao = { pessoaId: 'p-joao', nome: 'Pessoa Simulada 1' };
const maria = { pessoaId: 'p-maria', nome: 'Pessoa Simulada 2' };
const ana = { pessoaId: 'p-ana', nome: 'Gestora Simulada' };
const bia = { pessoaId: 'p-bia', nome: 'Gestora Simulada 2' };

describe('destinatários dos avisos do checklist semanal', () => {
  it('usuários: condutor fixo + posses abertas, sem repetir', () => {
    expect(usuariosDoVeiculo(joao, [maria, joao])).toEqual([joao, maria]);
    expect(usuariosDoVeiculo(null, [maria, maria])).toEqual([maria]);
    expect(semRepetir([joao], [joao, ana])).toEqual([joao, ana]);
  });

  it('gestor de outro departamento não recebe; sem restrição recebe', async () => {
    const deps = async (id: string) => (id === ana.pessoaId ? ['dep-pecas'] : undefined);
    expect(await gestoresDoVeiculo([ana, bia], { departamentoId: 'dep-servicos' }, deps)).toEqual([
      bia,
    ]);
    expect(await gestoresDoVeiculo([ana, bia], { departamentoId: 'dep-pecas' }, deps)).toEqual([
      ana,
      bia,
    ]);
    // veículo sem departamento: só o gestor sem restrição
    expect(await gestoresDoVeiculo([ana, bia], { departamentoId: null }, deps)).toEqual([bia]);
  });

  it('id_evento determinístico e só quem tem telefone recebe', () => {
    expect(idEvento('checklist_liberado', 'ck1', 'p1')).toBe('checklist_liberado:ck1:p1');
    const itens = montarNotificacoes(
      'checklist_bloqueio',
      'v1:2026-12-04T21:00:00.000Z',
      [joao, maria],
      new Map([[joao.pessoaId, '+5566999990001']]),
      { placa: 'CKS0C03', prazo: '2026-12-04T21:00:00.000Z' },
    );
    expect(itens).toEqual([
      {
        idEvento: 'checklist_bloqueio:v1:2026-12-04T21:00:00.000Z:p-joao',
        tipo: 'checklist_bloqueio',
        pessoaId: 'p-joao',
        telefone: '+5566999990001',
        dados: { placa: 'CKS0C03', prazo: '2026-12-04T21:00:00.000Z' },
      },
    ]);
  });

  it('interseção de restrições', () => {
    expect(interseccao(undefined, undefined)).toBeUndefined();
    expect(interseccao(['a'], undefined)).toEqual(['a']);
    expect(interseccao(undefined, ['b'])).toEqual(['b']);
    expect(interseccao(['a', 'b'], ['b', 'c'])).toEqual(['b']);
    expect(interseccao(['a'], ['c'])).toEqual([]);
  });
});
