import { describe, expect, it, vi } from 'vitest';
import {
  ABASTECIMENTO_JSON,
  CHAMADO_JSON,
  CHECKLIST_JSON,
  CONDUTOR_JSON,
  FICHA_JSON,
  SEMANA_JSON,
  VEICULO_GESTAO_JSON,
} from './__fixtures__/respostas';
import {
  ApiError,
  abastecimentoSchema,
  chamadoSchema,
  chavesParaCamel,
  checklistSchema,
  condutorFichaSchema,
  fichaSchema,
  semanaSchema,
  veiculoGestaoSchema,
  type VeiculosApi,
} from './api';
import { carregarFicha, carregarLista } from './paginas';

vi.mock('./cliente', () => ({ obterVeiculosApi: () => ({}) }));

const camel = <T>(schema: { parse: (v: unknown) => T }, json: unknown) =>
  schema.parse(chavesParaCamel(json));
const V = VEICULO_GESTAO_JSON.id;

function apiFalsa(mudar: Partial<Record<keyof VeiculosApi, unknown>> = {}) {
  const polo = camel(veiculoGestaoSchema, VEICULO_GESTAO_JSON);
  return {
    gestao: vi
      .fn()
      .mockResolvedValue([
        polo,
        { ...polo, id: 'v2', departamento: { id: 'd2', nome: 'Comercial' } },
      ]),
    departamentos: vi.fn().mockResolvedValue([{ id: 'd1', nome: 'Serviços' }]),
    semana: vi.fn().mockResolvedValue([camel(semanaSchema, SEMANA_JSON)]),
    idPorPlaca: vi.fn().mockResolvedValue(V),
    ficha: vi.fn().mockResolvedValue(camel(fichaSchema, FICHA_JSON)),
    condutores: vi.fn().mockResolvedValue([camel(condutorFichaSchema, CONDUTOR_JSON)]),
    linhaDoTempo: vi.fn().mockResolvedValue([]),
    checklists: vi.fn().mockResolvedValue([camel(checklistSchema, CHECKLIST_JSON)]),
    abastecimentos: vi.fn().mockResolvedValue([camel(abastecimentoSchema, ABASTECIMENTO_JSON)]),
    chamados: vi.fn().mockResolvedValue([camel(chamadoSchema, CHAMADO_JSON)]),
    pessoasAtivas: vi.fn().mockResolvedValue([{ id: 'p9', nome: 'Pessoa', ativo: true }]),
    ...mudar,
  } as unknown as VeiculosApi & Record<string, ReturnType<typeof vi.fn>>;
}

describe('carregarLista', () => {
  const D2 = 'd2000000-0000-4000-8000-000000000002';
  const E1 = 'e1000000-0000-4000-8000-000000000001';
  const F1 = 'f1000000-0000-4000-8000-000000000001';

  it('situação ATIVO por padrão; chips da lista inteira; KPIs seguem o setor do topo', async () => {
    const api = apiFalsa({
      gestao: vi.fn().mockResolvedValue([
        camel(veiculoGestaoSchema, VEICULO_GESTAO_JSON),
        {
          ...camel(veiculoGestaoSchema, VEICULO_GESTAO_JSON),
          id: 'v2',
          departamento: { id: D2, nome: 'Comercial' },
        },
      ]),
    });
    const r = await carregarLista(
      { busca: 'polo', situacao: undefined, departamento: D2, pagina: undefined },
      api,
    );
    expect(api.gestao).toHaveBeenCalledWith({ busca: 'polo', situacao: 'ativo' });
    if (!r.ok) throw new Error('esperava ok');
    expect(r.chips.map((c) => [c.rotulo, c.total])).toEqual([
      ['Todos', 2],
      ['Comercial', 1],
      ['Serviços', 1],
    ]);
    expect(r.kpis.total).toBe(1);
    expect(r.pagina.itens.map((v) => v.id)).toEqual(['v2']);
    expect(r.semana.get(V)?.status).toBe('entregue');
  });

  it('lê o filtro global: unidade vai para a API, empresa filtra a lista e os chips', async () => {
    const polo = camel(veiculoGestaoSchema, VEICULO_GESTAO_JSON);
    const api = apiFalsa({
      gestao: vi.fn().mockResolvedValue([
        { ...polo, empresaId: E1, filial: { ...polo.filial, id: F1 } },
        { ...polo, id: 'v2', empresaId: null, filial: { ...polo.filial, id: F1 } },
      ]),
    });
    const r = await carregarLista({ empresa: E1, filial_id: F1 }, api);
    expect(api.gestao).toHaveBeenCalledWith({ busca: undefined, situacao: 'ativo', filialId: F1 });
    if (!r.ok) throw new Error('esperava ok');
    expect(r.pagina.itens.map((v) => v.id)).toEqual([V]);
    expect(r.chips[0]).toMatchObject({ rotulo: 'Todos', total: 1 });
  });

  it('erro da API vira estado de erro com "Tentar de novo" na mesma URL', async () => {
    const api = apiFalsa({ gestao: vi.fn().mockRejectedValue(new ApiError(503, 'API fora.')) });
    const r = await carregarLista(
      { busca: 'polo', situacao: 'inativo', departamento: undefined, pagina: undefined },
      api,
    );
    expect(r).toEqual({
      ok: false,
      erro: 'API fora.',
      tentarDeNovo: '/veiculos?busca=polo&situacao=inativo',
    });
    const fora = await carregarLista(
      { busca: undefined, situacao: undefined, departamento: undefined, pagina: undefined },
      apiFalsa({ gestao: vi.fn().mockRejectedValue(new Error('zod')) }),
    );
    expect(fora.ok === false && fora.erro).toBe('A resposta da API veio fora do formato esperado.');
  });
});

describe('carregarFicha', () => {
  it('por id: junta ficha, abas e C2; pessoas só quando pedido', async () => {
    const api = apiFalsa();
    const r = await carregarFicha(V, {}, api);
    if (!r.ok) throw new Error('esperava ok');
    expect(r.semana?.status).toBe('entregue');
    expect(r.dados.abastecimentos).toHaveLength(1);
    expect(r.pessoas).toEqual([]);
    expect(api.idPorPlaca).not.toHaveBeenCalled();
    const comPessoas = await carregarFicha(V, { pessoas: true }, api);
    expect(comPessoas.ok && comPessoas.pessoas).toHaveLength(1);
    expect(api.pessoasAtivas).toHaveBeenCalledWith('f1');
  });

  it('por placa (links antigos) e 404 = não encontrado', async () => {
    const api = apiFalsa();
    expect((await carregarFicha('RQP3E45', {}, api)).ok).toBe(true);
    expect(api.idPorPlaca).toHaveBeenCalledWith('RQP3E45');
    const semPlaca = apiFalsa({ idPorPlaca: vi.fn().mockResolvedValue(null) });
    expect(await carregarFicha('ZZZ9Z99', {}, semPlaca)).toEqual({
      ok: false,
      naoEncontrado: true,
    });
    const fora = apiFalsa({
      ficha: vi.fn().mockRejectedValue(new ApiError(404, 'Veículo não encontrado.')),
    });
    expect(await carregarFicha(V, {}, fora)).toEqual({ ok: false, naoEncontrado: true });
  });

  it('outro erro = estado de erro', async () => {
    const api = apiFalsa({ chamados: vi.fn().mockRejectedValue(new ApiError(500, 'Falha.')) });
    expect(await carregarFicha(V, {}, api)).toEqual({
      ok: false,
      erro: 'Falha.',
      tentarDeNovo: `/veiculos/${V}`,
    });
  });
});
