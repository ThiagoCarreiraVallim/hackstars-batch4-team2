import { describe, expect, it } from 'vitest';
import { SEMANA_JSON, VEICULO_GESTAO_JSON } from './__fixtures__/respostas';
import { chavesParaCamel, semanaSchema, veiculoGestaoSchema, type VeiculoGestao } from './api';
import {
  chipsDepartamento,
  filtrarDepartamento,
  kpisVeiculos,
  nomesCondutores,
  paginar,
  prazoRevisao,
  textoPrazoC2,
  textoRevisao,
  urlLista,
} from './apresentacao';

const BASE = veiculoGestaoSchema.parse(chavesParaCamel(VEICULO_GESTAO_JSON));
const veiculo = (mudar: Partial<VeiculoGestao>): VeiculoGestao => ({ ...BASE, ...mudar });

const LISTA = [
  BASE,
  veiculo({
    id: 'v2',
    frota: 'propria',
    vinculo: 'emprestado',
    cartaoStatus: 'bloqueado',
    departamento: { id: 'd2', nome: 'Comercial' },
    crlv: { situacao: 'sem_documento', vencimento: null, situacaoVencimento: 'sem_documento' },
  }),
  veiculo({ id: 'v3', frota: 'propria', vinculo: 'proprio', departamento: null, condutores: [] }),
];

describe('KPIs e chips da lista', () => {
  it('conta próprios, locados, checklist em dia, bloqueados, emprestados e sem CRLV', () => {
    const semana = new Map([
      [BASE.id, semanaSchema.parse(chavesParaCamel(SEMANA_JSON))],
      [
        'v3',
        {
          ...semanaSchema.parse(chavesParaCamel(SEMANA_JSON)),
          veiculoId: 'v3',
          status: 'bloqueado' as const,
        },
      ],
    ]);
    expect(kpisVeiculos(LISTA, semana)).toEqual({
      total: 3,
      proprios: 2,
      locados: 1,
      checklistEmDia: 1,
      percentualChecklist: 1 / 3,
      bloqueados: 2,
      emprestados: 1,
      semCrlv: 1,
    });
    expect(kpisVeiculos([], new Map()).percentualChecklist).toBeNull();
  });

  it('chips: Todos + departamentos com veículo, em ordem alfabética', () => {
    expect(chipsDepartamento(LISTA, [{ id: 'd9', nome: 'Oficina' }])).toEqual([
      { id: '', rotulo: 'Todos', total: 3 },
      { id: 'd2', rotulo: 'Comercial', total: 1 },
      { id: 'd1', rotulo: 'Serviços', total: 1 },
    ]);
    expect(filtrarDepartamento(LISTA, 'd2').map((v) => v.id)).toEqual(['v2']);
    expect(filtrarDepartamento(LISTA, undefined)).toHaveLength(3);
  });

  it('paginação limita a página ao intervalo', () => {
    const itens = Array.from({ length: 60 }, (_, i) => i);
    expect(paginar(itens, 2)).toMatchObject({ pagina: 2, paginas: 3, total: 60 });
    expect(paginar(itens, 2).itens[0]).toBe(25);
    expect(paginar(itens, 99).pagina).toBe(3);
    expect(paginar(itens, Number.NaN).pagina).toBe(1);
    expect(paginar([], 1)).toMatchObject({ pagina: 1, paginas: 1, itens: [] });
  });
});

describe('textos', () => {
  it('revisão: dias quando há km/dia; senão o km alvo', () => {
    expect(textoRevisao(BASE.revisao)).toBe('em ~44 dias');
    expect(textoRevisao({ ...BASE.revisao, dias: 1 })).toBe('em ~1 dia');
    expect(textoRevisao({ ...BASE.revisao, dias: 0 })).toBe('agora');
    expect(textoRevisao({ ...BASE.revisao, dias: null })).toBe('20.000 km');
    expect(prazoRevisao(BASE.revisao)).toBe('em cerca de 44 dias');
    expect(prazoRevisao({ ...BASE.revisao, dias: null })).toBe('faltam 1.760 km');
    expect(prazoRevisao({ ...BASE.revisao, dias: 0 })).toBe('já no km da revisão');
  });

  it('prazo do C2 em Cuiabá', () => {
    expect(textoPrazoC2(new Date('2026-11-27T21:00:00Z'))).toBe('até sex 17h');
    expect(textoPrazoC2(new Date('2026-11-27T21:30:00Z'))).toBe('até sex 17h30');
  });

  it('condutores: principal primeiro; sem condutor = null', () => {
    expect(nomesCondutores(BASE)).toBe('Pessoa Simulada A, Pessoa Simulada B');
    expect(nomesCondutores(LISTA[2]!)).toBeNull();
  });

  it('URL da lista preserva e troca filtros', () => {
    expect(
      urlLista({ busca: 'polo', pagina: '2' }, { pagina: undefined, departamento: 'd1' }),
    ).toBe('/veiculos?busca=polo&departamento=d1');
    expect(urlLista({}, {})).toBe('/veiculos');
  });
});
