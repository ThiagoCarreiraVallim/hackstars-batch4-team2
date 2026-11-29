// Carga de dados das páginas /veiculos e /veiculos/[id] (o page.tsx fica fino). Erro da API vira
// estado de erro com "Tentar de novo"; 404 ou fora do escopo vira notFound() na página.
import {
  ApiError,
  type DadosAbas,
  type Ficha,
  type LinhaSemana,
  type PessoaAtiva,
  type VeiculoGestao,
  type VeiculosApi,
} from './api';
import {
  chipsDepartamento,
  filtrarDepartamento,
  kpisVeiculos,
  paginar,
  urlLista,
  type ChipDepartamento,
  type KpisVeiculos,
  type Pagina,
} from './apresentacao';
import { obterVeiculosApi } from './cliente';

type Falha = { ok: false; erro: string; tentarDeNovo: string };

const mensagem = (e: unknown) =>
  e instanceof ApiError ? e.message : 'A resposta da API veio fora do formato esperado.';

export type ResultadoLista =
  | {
      ok: true;
      kpis: KpisVeiculos;
      chips: ChipDepartamento[];
      pagina: Pagina<VeiculoGestao>;
      semana: Map<string, LinhaSemana>;
    }
  | Falha;

export async function carregarLista(
  filtros: Partial<Record<'busca' | 'situacao' | 'departamento' | 'pagina', string>>,
  api: VeiculosApi = obterVeiculosApi('pagina'),
): Promise<ResultadoLista> {
  try {
    const [lista, departamentos, semana] = await Promise.all([
      api.gestao({ busca: filtros.busca, situacao: filtros.situacao || 'ativo' }),
      api.departamentos(),
      api.semana(),
    ]);
    const porVeiculo = new Map(semana.map((s) => [s.veiculoId, s]));
    const filtrada = filtrarDepartamento(lista, filtros.departamento);
    return {
      ok: true,
      kpis: kpisVeiculos(filtrada, porVeiculo),
      chips: chipsDepartamento(lista, departamentos),
      pagina: paginar(filtrada, Number(filtros.pagina ?? 1)),
      semana: porVeiculo,
    };
  } catch (e) {
    return { ok: false, erro: mensagem(e), tentarDeNovo: urlLista(filtros, {}) };
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ResultadoFicha =
  | {
      ok: true;
      ficha: Ficha;
      semana: LinhaSemana | undefined;
      dados: DadosAbas;
      /** Só para quem edita condutores (gestão de frota). */
      pessoas: PessoaAtiva[];
    }
  | { ok: false; naoEncontrado: true }
  | (Falha & { naoEncontrado?: false });

/** `param` = id do veículo ou placa (links antigos). */
export async function carregarFicha(
  param: string,
  { pessoas: carregarPessoas = false } = {},
  api: VeiculosApi = obterVeiculosApi('pagina'),
): Promise<ResultadoFicha> {
  const tentarDeNovo = `/veiculos/${encodeURIComponent(param)}`;
  try {
    const id = UUID.test(param) ? param : await api.idPorPlaca(param);
    if (!id) return { ok: false, naoEncontrado: true };
    const [ficha, condutores, eventos, semana, checklists, abastecimentos, chamados] =
      await Promise.all([
        api.ficha(id),
        api.condutores(id),
        api.linhaDoTempo(id),
        api.semana({ veiculoId: id }),
        api.checklists(id),
        api.abastecimentos(id),
        api.chamados(id),
      ]);
    const pessoas = carregarPessoas ? await api.pessoasAtivas(ficha.filial.id) : [];
    return {
      ok: true,
      ficha,
      semana: semana.find((s) => s.veiculoId === id),
      dados: { condutores, checklists, abastecimentos, chamados, eventos },
      pessoas,
    };
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return { ok: false, naoEncontrado: true };
    return { ok: false, erro: mensagem(e), tentarDeNovo };
  }
}

/**
 * "Baixar CRLV" na gestão: repassa o arquivo da API (que audita o download) sem expor o token.
 * Sem `documentos:ler` = 403; a API ainda confere o escopo do token.
 */
export async function respostaCrlv(
  veiculoId: string,
  podeLer: boolean,
  api: VeiculosApi = obterVeiculosApi('acao'),
): Promise<Response> {
  if (!podeLer) return new Response('Seu perfil não vê documentos.', { status: 403 });
  try {
    const r = await api.arquivoCrlv(veiculoId);
    return new Response(r.body, {
      headers: {
        'content-type': r.headers.get('content-type') ?? 'application/octet-stream',
        'content-disposition': 'inline; filename="crlv"',
        'cache-control': 'private, no-store',
      },
    });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 502;
    return new Response(mensagem(e), { status });
  }
}
