import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SEMANA_JSON, VEICULO_GESTAO_JSON } from '@/lib/veiculos-api/__fixtures__/respostas';
import {
  chavesParaCamel,
  semanaSchema,
  veiculoGestaoSchema,
  type VeiculoGestao,
} from '@/lib/veiculos-api/api';
import { paginar } from '@/lib/veiculos-api/apresentacao';
import { FiltrosVeiculos, KpisVeiculos, PaginacaoVeiculos, TabelaVeiculos } from './lista-veiculos';

const POLO = veiculoGestaoSchema.parse(chavesParaCamel(VEICULO_GESTAO_JSON));
const SEM_CONDUTOR: VeiculoGestao = {
  ...POLO,
  id: 'v2',
  placa: 'SBU5F67',
  frota: 'propria',
  departamento: null,
  condutores: [],
  revisao: { ...POLO.revisao, dias: null },
  crlv: { situacao: 'sem_documento', vencimento: null, situacaoVencimento: 'sem_documento' },
};
const semana = new Map([[POLO.id, semanaSchema.parse(chavesParaCamel(SEMANA_JSON))]]);
const vazio = { busca: undefined, situacao: undefined, departamento: undefined, pagina: undefined };

describe('lista de veículos', () => {
  it('KPIs do protótipo v14', () => {
    const html = renderToStaticMarkup(
      <KpisVeiculos
        kpis={{
          total: 255,
          proprios: 200,
          locados: 55,
          checklistEmDia: 204,
          percentualChecklist: 0.8,
          bloqueados: 3,
          emprestados: 4,
          semCrlv: 10,
        }}
      />,
    );
    for (const t of [
      'Veículos',
      '200 próprios · 55 locados',
      'Checklist em dia',
      '80% da frota',
      'Bloqueados',
      'Emprestados',
      'Sem CRLV',
    ]) {
      expect(html).toContain(t);
    }
  });

  it('tabela com as colunas, linha clicável, condutores e selos', () => {
    const html = renderToStaticMarkup(
      <TabelaVeiculos pagina={paginar([POLO, SEM_CONDUTOR], 1)} semana={semana} />,
    );
    for (const c of [
      'Placa',
      'Modelo',
      'Frota',
      'Filial',
      'Departamento',
      'Condutores',
      'Hodômetro',
      'Checklist',
      'Próxima revisão',
      'CRLV',
    ]) {
      expect(html).toContain(`>${c}</th>`);
    }
    expect(html).toContain(`href="/veiculos/${POLO.id}"`);
    expect(html).toContain('RQP-3E45');
    expect(html).toContain('Pessoa Simulada A, Pessoa Simulada B');
    expect(html).toContain('sem condutor');
    expect(html).toContain('18.240 km');
    expect(html).toContain('Entregue');
    expect(html).toContain('em ~44 dias');
    expect(html).toContain('20.000 km');
    expect(html).toContain('Não liberado');
    expect(html).toContain('Sem documento');
    expect(html).toContain('Locado');
    expect(html).toContain('Próprio');
  });

  it('vazio', () => {
    const html = renderToStaticMarkup(
      <TabelaVeiculos pagina={paginar([], 1)} semana={new Map()} />,
    );
    expect(html).toContain('Nenhum veículo com esses filtros.');
  });

  it('chips de departamento com contagem e situação ATIVO por padrão', () => {
    const html = renderToStaticMarkup(
      <FiltrosVeiculos
        chips={[
          { id: '', rotulo: 'Todos', total: 2 },
          { id: 'd1', rotulo: 'Serviços', total: 1 },
        ]}
        filtros={{ ...vazio, departamento: 'd1', busca: 'polo' }}
      />,
    );
    expect(html).toContain('Todos · 2');
    expect(html).toContain('Serviços · 1');
    expect(html).toContain('href="/veiculos?busca=polo&amp;departamento=d1"');
    expect(html).toContain('aria-current="page"');
    expect(html).toMatch(/<option value="ativo" selected="">Ativo/);
    expect(html).toContain('name="departamento" value="d1"');
  });

  it('a busca leva o filtro global do topo (empresa, unidade e setor) adiante', () => {
    const html = renderToStaticMarkup(
      <FiltrosVeiculos
        chips={[{ id: '', rotulo: 'Todos', total: 0 }]}
        filtros={{ ...vazio, empresa: 'e1,e2', filial_id: 'f1' }}
      />,
    );
    expect(html).toContain('name="empresa" value="e1,e2"');
    expect(html).toContain('name="filial_id" value="f1"');
    expect(html).not.toContain('name="departamento"');
  });

  it('paginação só com mais de uma página', () => {
    const lista = Array.from({ length: 30 }, (_, i) => ({ ...POLO, id: `v${i}` }));
    expect(
      renderToStaticMarkup(<PaginacaoVeiculos pagina={paginar([POLO], 1)} filtros={vazio} />),
    ).toBe('');
    const html = renderToStaticMarkup(
      <PaginacaoVeiculos pagina={paginar(lista, 2)} filtros={vazio} />,
    );
    expect(html).toContain('Página 2 de 2');
    expect(html).toContain('Anterior');
    expect(html).not.toContain('Próxima');
  });
});
