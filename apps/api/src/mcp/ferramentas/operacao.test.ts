import { describe, expect, it, vi } from 'vitest';
import { D_SERVICOS, DIRETORIA, F_SINOP, GESTOR, porNome, rodar } from '../../__fixtures__/mcp';
import type { ChamadosService } from '../../chamados/chamados.service';
import type { ChecklistSemanalService } from '../../checklists/semanal/checklist-semanal.service';
import { podeUsar } from '../ferramenta';
import { ferramentasOperacao } from './operacao';

const prazo = new Date('2026-11-20T21:00:00Z');
const veiculo = (placa: string, status: string, extra: object = {}) => ({
  veiculoId: `c1000000-0000-4000-8000-00000000000${placa.length}`,
  placa,
  modelo: 'Hilux',
  departamento: 'Serviços',
  usuarios: [{ pessoaId: 'c0000000-0000-4000-8000-000000000001', nome: 'João' }],
  status,
  prazo,
  ultimoChecklistEm: null,
  aprovacaoAte: null,
  checklistId: null,
  fotosRefazer: [],
  ...extra,
});

const chamado = (etapa: string, categoria: string, atrasado: boolean, protocolo: string) => ({
  etapa,
  categoria,
  categoriaNome: categoria === 'pneus' ? 'Pneus' : null,
  atrasado,
  protocolo,
  placa: 'ABC1D23',
});

function montar() {
  const semanal = {
    semana: vi.fn().mockResolvedValue([
      veiculo('AAA1A11', 'bloqueado'),
      veiculo('BBB2B22', 'em_aprovacao', {
        ultimoChecklistEm: new Date('2026-11-21T12:00:00Z'),
        aprovacaoAte: new Date('2026-11-21T12:10:00Z'),
      }),
      veiculo('CCC3C33', 'entregue'),
    ]),
  };
  const chamados = {
    listar: vi
      .fn()
      .mockResolvedValue([
        chamado('novo', 'pneus', true, 'OS-1'),
        chamado('em_tratamento', 'pneus', false, 'OS-2'),
        chamado('em_tratamento', 'mecanica', true, 'OS-3'),
        chamado('resolvido', 'mecanica', false, 'OS-4'),
      ]),
  };
  const lista = ferramentasOperacao({
    semanal: semanal as unknown as ChecklistSemanalService,
    chamados: chamados as unknown as ChamadosService,
  });
  return { lista, semanal, chamados };
}

describe('ferramentas de operação', () => {
  it('checklists_semana: exige checklists:ler (diretoria não tem)', () => {
    const { lista } = montar();
    const f = porNome(lista, 'checklists_semana');
    expect(podeUsar(f, GESTOR)).toBe(true);
    expect(podeUsar(f, DIRETORIA)).toBe(false);
  });

  it('checklists_semana: lista quem falta, com contagem e datas em Cuiabá', async () => {
    const { lista, semanal } = montar();
    const r = await rodar(
      porNome(lista, 'checklists_semana'),
      { filial_id: F_SINOP, departamento_id: D_SERVICOS },
      GESTOR,
    );
    expect(semanal.semana).toHaveBeenCalledWith(
      GESTOR,
      { filialId: F_SINOP, departamento: D_SERVICOS },
      expect.any(Date),
    );
    expect(r.artefato).toMatchObject({
      kind: 'list',
      subtitle: 'entregue: 1 · em aprovação: 1 · bloqueado: 1',
      note: 'Prazo: 20/11/2026 às 17 h (Cuiabá).',
      total: 2,
      items: [
        { title: 'AAA1A11', tone: 'critico', subtitle: 'Hilux · Serviços · João' },
        {
          title: 'BBB2B22',
          status: 'em aprovação',
          fields: [
            { label: 'Último checklist', value: '21/11/2026' },
            { label: 'Aprovação até', value: '21/11/2026' },
          ],
        },
      ],
    });
    expect(r.resumo).toContain('AAA1A11 (bloqueado)');
  });

  it('checklists_semana: filtro por status e área vazia', async () => {
    const { lista, semanal } = montar();
    const f = porNome(lista, 'checklists_semana');
    const r = await rodar(f, { status: 'entregue' }, GESTOR);
    expect(r.artefato).toMatchObject({ total: 1, items: [{ title: 'CCC3C33', tone: 'ok' }] });
    semanal.semana.mockResolvedValueOnce([]);
    const vazio = await rodar(f, {}, GESTOR);
    expect(vazio.artefato).toMatchObject({ subtitle: 'Nenhum veículo na área', items: [] });
    expect(vazio.resumo).toMatch(/^Nenhum veículo/);
  });

  it('chamados_resumo: tabela categoria × etapa só dos abertos, com atrasados e totais', async () => {
    const { lista, chamados } = montar();
    const r = await rodar(porNome(lista, 'chamados_resumo'), { desde: '2026-11-01' }, GESTOR);
    expect(chamados.listar.mock.calls[0]![0]).toMatchObject({
      limite: 500,
      desde: new Date('2026-11-01T04:00:00Z'),
    });
    expect(r.artefato).toMatchObject({
      kind: 'report',
      title: 'Chamados abertos',
      rows: [
        { categoria: 'Pneus', novo: 1, em_tratamento: 1, atrasados: 1, total: 2 },
        { categoria: 'mecanica', novo: 0, em_tratamento: 1, atrasados: 1, total: 1 },
      ],
      totals: { categoria: 'Total', novo: 1, em_tratamento: 2, atrasados: 2, total: 3 },
      note: 'Atrasados: OS-1 (ABC1D23), OS-3 (ABC1D23)',
    });
    expect(r.resumo).toContain('3 chamados abertos (novo: 1, em tratamento: 2); atrasados: 2');
  });

  it('chamados_resumo: com resolvidos ganha as colunas; sem chamados diz que não há', async () => {
    const { lista, chamados } = montar();
    const f = porNome(lista, 'chamados_resumo');
    const r = await rodar(f, { incluir_resolvidos: true }, GESTOR);
    expect(r.artefato).toMatchObject({ totals: { resolvido: 1, cancelado: 0, total: 4 } });
    chamados.listar.mockResolvedValueOnce([]);
    expect((await rodar(f, {}, GESTOR)).resumo).toMatch(/^Nenhum chamado/);
  });
});
