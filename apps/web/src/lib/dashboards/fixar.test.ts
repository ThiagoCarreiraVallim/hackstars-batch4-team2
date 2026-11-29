import { describe, expect, it } from 'vitest';
import { FILE, METRIC, evento } from '../assistente/__fixtures__/chat';
import { NOVO_DASHBOARD, consultaDoCartao, entradaDaFixacao } from './fixar';

const chamada = { id: 'call-metric', nome: 'gastos_por_periodo', args: { de: '2026-10' } };

describe('consultaDoCartao', () => {
  it('a consulta da chamada que gerou o cartão, com o título', () => {
    expect(consultaDoCartao(evento(METRIC), chamada)).toEqual({
      ferramenta: 'gastos_por_periodo',
      argumentos: { de: '2026-10' },
      titulo: 'Gasto com diesel',
    });
  });

  it('título longo é cortado em 80', () => {
    const longo = { ...evento(METRIC), title: 'x'.repeat(100) };
    expect(consultaDoCartao(longo, chamada)?.titulo).toHaveLength(80);
  });

  it('sem chamada, arquivo ou busca de ids: sem botão', () => {
    expect(consultaDoCartao(evento(METRIC), undefined)).toBeNull();
    expect(consultaDoCartao(evento(FILE), { ...chamada, nome: 'gerar_relatorio' })).toBeNull();
    expect(consultaDoCartao(evento(METRIC), { ...chamada, nome: 'opcoes_filtro' })).toBeNull();
  });
});

describe('entradaDaFixacao', () => {
  const consulta = { ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota' };

  it('dashboard escolhido ou novo, com o título digitado (ou o do cartão)', () => {
    expect(
      entradaDaFixacao(consulta, { destino: 'd1', novoNome: '', titulo: '  Nota da filial ' }),
    ).toEqual({
      ferramenta: 'nota_da_frota',
      argumentos: {},
      titulo: 'Nota da filial',
      dashboardId: 'd1',
    });
    expect(
      entradaDaFixacao(consulta, { destino: NOVO_DASHBOARD, novoNome: ' Semana ', titulo: '' }),
    ).toEqual({ ferramenta: 'nota_da_frota', argumentos: {}, titulo: 'Nota', novoNome: 'Semana' });
    expect(
      entradaDaFixacao(
        { ferramenta: 'f', argumentos: {} },
        { destino: 'd', novoNome: '', titulo: '' },
      ),
    ).toEqual({ ferramenta: 'f', argumentos: {}, dashboardId: 'd' });
  });
});
