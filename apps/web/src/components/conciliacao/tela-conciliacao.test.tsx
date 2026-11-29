import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CONCILIACAO } from '@/lib/conciliacao/__fixtures__/resposta';
import { conciliacaoSchema } from '@/lib/conciliacao/tela';
import { TelaConciliacao } from './tela-conciliacao';

const dados = conciliacaoSchema.parse(CONCILIACAO);
const acao = vi.fn();
const tela = (o: Partial<Parameters<typeof TelaConciliacao>[0]> = {}) =>
  renderToStaticMarkup(
    <TelaConciliacao
      dados={dados}
      filtros={{ mes: '2026-11', soDesvios: true }}
      meses={['2026-11', '2026-10']}
      podeAprovar
      acaoAprovar={acao}
      {...o}
    />,
  );

describe('TelaConciliacao', () => {
  it('resumo, só o desvio pendente e o painel com o formulário de aprovação', () => {
    const html = tela();
    for (const t of [
      'Conciliação de km · nov/2026',
      'Km rastreados',
      'Desvios pendentes',
      '1 já aprovados',
      'QBA-1D23',
      'O que pode explicar',
      'Aprovar desvio',
      'CSV Mobi7',
    ])
      expect(html).toContain(t);
    expect(html).not.toContain('RAB-2C34');
  });

  it('todos: mostra o aprovado com a justificativa; sem permissão, sem formulário', () => {
    const html = tela({
      filtros: { mes: '2026-11', soDesvios: false, placa: 'RAB2C34' },
      podeAprovar: false,
    });
    expect(html).toContain('RAB-2C34');
    expect(html).toContain('Desvio aprovado');
    expect(html).toContain('Atendimento interno sem OS');
    expect(html).not.toContain('Aprovar desvio');
  });

  it('links do mês e do veículo mantêm a unidade do filtro global', () => {
    const unidade = '7a000000-0000-4000-8000-000000000001';
    const html = tela({
      filtros: { mes: '2026-11', soDesvios: true, global: { empresas: [], filialId: unidade } },
    });
    expect(html).toContain(`href="/conciliacao?mes=2026-10&amp;filial_id=${unidade}"`);
  });

  it('nenhum pendente: aviso com link para ver todos; mês sem dados: estado vazio', () => {
    const semPendente = { ...dados, linhas: dados.linhas.filter((l) => l.aprovacao) };
    expect(tela({ dados: semPendente })).toContain('Nenhum desvio pendente.');
    const vazio = tela({ dados: { ...dados, linhas: [] } });
    expect(vazio).toContain('Sem dados de km neste mês.');
    expect(vazio).toContain('Ir para Importação');
  });
});
