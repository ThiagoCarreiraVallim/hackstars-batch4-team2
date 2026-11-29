import { describe, expect, it, vi } from 'vitest';
import { ApiError, IndicadoresApi } from '../indicadores/api';
import { FIXTURE_C3 } from './__fixtures__/indicadores-c3';
import { configTeste } from './__fixtures__/dados';
import {
  carregarDados,
  carregarValores,
  consultaDaConfig,
  dadosServem,
  paraDados,
  valoresServem,
} from './fonte';
import { SEM_VALOR } from './pivo';

const EMPRESA = FIXTURE_C3.EMPRESAS[0].id;
const FILIAL = FIXTURE_C3.FILIAIS[0].id;

function json(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** API da C3 com fetch falso; devolve também as URLs chamadas. */
function apiFalsa(resposta: () => Response) {
  const chamadas: URL[] = [];
  const http = vi.fn(async (url: string | URL | Request) => {
    chamadas.push(new URL(String(url)));
    return resposta();
  }) as unknown as typeof fetch;
  return { api: new IndicadoresApi('http://api', async () => 'tk', http), chamadas };
}

const GASTOS = {
  linhas: [
    {
      mes: '2025-01',
      categoria: 'combustivel',
      empresa: 'Alfa',
      empresa_id: EMPRESA,
      valor: 100,
      litros: 20,
    },
    {
      mes: '2025-01',
      categoria: 'manutencao',
      empresa: null,
      empresa_id: null,
      valor: 40,
      litros: null,
    },
  ],
  origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'simulado' },
};

describe('consultaDaConfig', () => {
  it('só manda o filtro simples quando a dimensão tem exatamente um valor (uuid onde é id)', () => {
    expect(
      consultaDaConfig(
        configTeste({
          filtros: {
            empresa: [EMPRESA],
            cidade: ['Cuiabá'],
            filial: [FILIAL, 'outra'],
            departamento: ['nao-uuid'],
          },
        }),
      ),
    ).toEqual({ empresa: EMPRESA, cidade: 'Cuiabá' });
    expect(consultaDaConfig(configTeste({ filtros: { cidade: [SEM_VALOR] } }))).toEqual({});
    expect(consultaDaConfig(configTeste({ filtros: { filial: [FILIAL] } }))).toEqual({
      filialId: FILIAL,
    });
  });
});

describe('carregarDados', () => {
  it('pede /indicadores/gastos com agrupar = linhas + colunas + filtros e valida a resposta', async () => {
    const { api, chamadas } = apiFalsa(() => json(GASTOS));
    const c = configTeste({
      linhas: 'mes',
      colunas: 'categoria',
      filtros: { empresa: [EMPRESA], frota: ['propria', 'locada'] },
    });
    const r = await carregarDados(api, c, { simulada: false });
    const url = chamadas[0]!;
    expect(url.pathname).toBe('/indicadores/gastos');
    expect(url.searchParams.get('agrupar')).toBe('mes,empresa,categoria,frota');
    expect(url.searchParams.get('empresa')).toBe(EMPRESA);
    expect(url.searchParams.get('de')).toBe(c.periodo.de);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.dados.fixture).toBe(false);
    expect(r.dados.origem?.manutencao).toBe('planilha');
    expect(r.dados.registros[0]).toEqual({
      d: { mes: '2025-01', empresa: EMPRESA, categoria: 'combustivel', frota: SEM_VALOR },
      valor: 100,
      litros: 20,
      quantidade: 0,
    });
    expect(r.dados.registros[1]!.d.empresa).toBe(SEM_VALOR);
    expect(r.dados.rotulos.empresa?.[EMPRESA]).toBe('Alfa');
    expect(r.dados.rotulos.categoria?.manutencao).toBe('Manutenção');
  });

  it('bloqueios: /indicadores/bloqueios com regra, veículo e condutor (só o nome)', async () => {
    const { api, chamadas } = apiFalsa(() =>
      json({
        linhas: [
          {
            mes: '2025-01',
            regra: 'media_km',
            regra_rotulo: 'Média',
            condutor: 'Pessoa X',
            condutor_id: 'c1',
            quantidade: 3,
          },
        ],
      }),
    );
    const c = configTeste({ indicador: 'bloqueios', linhas: 'regra', colunas: 'condutor' });
    const r = await carregarDados(api, c, { simulada: false });
    expect(chamadas[0]!.pathname).toBe('/indicadores/bloqueios');
    expect(chamadas[0]!.searchParams.get('agrupar')).toBe('regra,condutor');
    expect(r.ok && r.dados.registros[0]).toEqual({
      d: { regra: 'media_km', condutor: 'c1' },
      valor: 0,
      litros: 0,
      quantidade: 3,
    });
    expect(r.ok && r.dados.rotulos.condutor).toEqual({ c1: 'Pessoa X' });
    expect(r.ok && r.dados.origem).toBeNull();
  });

  it('resposta fora do contrato vira erro', async () => {
    const { api } = apiFalsa(() => json({ linhas: [{ valor: 'muito' }] }));
    expect(await carregarDados(api, configTeste(), { simulada: false })).toEqual({
      ok: false,
      motivo: 'erro',
    });
  });

  it('404 da C3: fixture na sessão simulada; estado "indisponível" fora dela', async () => {
    const { api } = apiFalsa(() => json({ message: 'Cannot GET' }, 404));
    expect(await carregarDados(api, configTeste(), { simulada: false })).toEqual({
      ok: false,
      motivo: 'indisponivel',
    });
    const r = await carregarDados(api, configTeste(), { simulada: true });
    expect(r.ok && r.dados.fixture).toBe(true);
    expect(r.ok && r.dados.registros.length).toBeGreaterThan(0);
    expect(r.ok && r.dados.agrupar).toEqual(['mes', 'categoria']);
  });

  it('API fora do ar: fixture só na sessão simulada; 500 é erro', async () => {
    const fora = {
      gastos: vi.fn().mockRejectedValue(new ApiError(502, 'fora')),
      bloqueios: vi.fn().mockRejectedValue(new ApiError(502, 'fora')),
    };
    const c = configTeste({ indicador: 'bloqueios', linhas: 'veiculo', colunas: null });
    const r = await carregarDados(fora, c, { simulada: true });
    expect(r.ok && r.dados.fonte).toBe('bloqueios');
    expect(r.ok && Object.keys(r.dados.rotulos.veiculo ?? {})).toHaveLength(10);
    expect(await carregarDados(fora, c, { simulada: false })).toEqual({
      ok: false,
      motivo: 'erro',
    });
    const { api } = apiFalsa(() => json({}, 500));
    expect(await carregarDados(api, c, { simulada: true })).toEqual({ ok: false, motivo: 'erro' });
  });

  it('fixture aplica os filtros simples', async () => {
    const fora = { gastos: vi.fn().mockRejectedValue(new ApiError(404, 'x')), bloqueios: vi.fn() };
    const c = configTeste({ linhas: 'empresa', colunas: null, filtros: { empresa: [EMPRESA] } });
    const r = await carregarDados(fora, c, { simulada: true });
    expect(r.ok && [...new Set(r.dados.registros.map((x) => x.d.empresa))]).toEqual([EMPRESA]);
  });
});

describe('carregarValores e dadosServem', () => {
  it('valores de uma dimensão: agrupa por ela sem o filtro dela', async () => {
    const { api, chamadas } = apiFalsa(() => json(GASTOS));
    const c = configTeste({ filtros: { empresa: [EMPRESA], frota: ['propria'] } });
    await carregarValores(api, c, 'empresa', { simulada: false });
    expect(chamadas[0]!.searchParams.get('agrupar')).toBe('mes,empresa,categoria,frota');
    expect(chamadas[0]!.searchParams.get('empresa')).toBeNull();
  });

  it('dadosServem: mesma fonte, período, consulta e agrupar que cobre a configuração', () => {
    const c = configTeste({ linhas: 'mes', colunas: 'categoria' });
    const d = paraDados(
      c,
      ['mes', 'categoria', 'cidade'],
      {},
      { linhas: [], origem: GASTOS.origem } as never,
      false,
    );
    expect(dadosServem(d, c)).toBe(true);
    expect(dadosServem(d, { ...c, colunas: 'frota' })).toBe(false);
    expect(dadosServem(d, { ...c, indicador: 'bloqueios' })).toBe(false);
    expect(dadosServem(d, { ...c, periodo: { de: '2020-01', ate: '2020-02' } })).toBe(false);
    expect(dadosServem(d, { ...c, filtros: { cidade: ['Cuiabá'] } })).toBe(false);
    expect(dadosServem(d, { ...c, filtros: { cidade: ['Cuiabá', 'Sinop'] } })).toBe(true);
    expect(valoresServem(d, c, 'cidade')).toBe(true);
    expect(valoresServem(d, c, 'frota')).toBe(false);
    const comSimples = { ...d, consulta: { cidade: 'Cuiabá' } };
    const cSimples = { ...c, filtros: { cidade: ['Cuiabá'] } };
    expect(dadosServem(comSimples, cSimples)).toBe(true);
    expect(valoresServem(comSimples, cSimples, 'cidade')).toBe(false);
    expect(valoresServem(comSimples, cSimples, 'mes')).toBe(true);
  });
});
