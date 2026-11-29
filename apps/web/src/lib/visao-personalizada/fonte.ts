// Fonte da visão personalizada: a C3 (GET /indicadores/gastos e /indicadores/bloqueios).
// Pede `agrupar` = linhas + colunas + dimensões com filtro, para os filtros múltiplos e os
// checkboxes saírem da mesma resposta. A resposta é validada com zod (schemas de
// lib/indicadores/api.ts, formato exato da C3). Sem a C3 (404, ou API fora do ar) na sessão
// simulada, usa a fixture sintética; fora dela, a tela diz que os indicadores não estão
// disponíveis.
import {
  ApiError,
  bloqueiosSchema,
  gastosSchema,
  type Bloqueios,
  type ConsultaIndicadores,
  type Gastos,
  type IndicadoresApi,
  type LinhaBloqueio,
  type LinhaGasto,
} from '../indicadores/api';
import { respostaBloqueiosFixture, respostaGastosFixture } from './__fixtures__/indicadores-c3';
import {
  agruparDaConfig,
  dimensoesDoIndicador,
  fonteDoIndicador,
  type ConfigVisao,
  type DimensaoVisao,
} from './config';
import { SEM_VALOR, type ConsultaC3, type DadosVisao, type Registro } from './pivo';

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const ROTULO_CATEGORIA: Record<string, string> = {
  combustivel: 'Combustível',
  manutencao: 'Manutenção',
  locacao: 'Locação',
};
const ROTULO_FROTA: Record<string, string> = { propria: 'Própria', locada: 'Locada' };
const ROTULO_COMBUSTIVEL: Record<string, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  flex: 'Flex',
};

const unico = (valores: string[] | undefined) =>
  valores?.length === 1 && valores[0] !== SEM_VALOR ? valores[0] : undefined;
const uuid = (v: string | undefined) => (v && RE_UUID.test(v) ? v : undefined);

/** Filtros simples da C3: só quando o filtro da dimensão tem exatamente um valor. */
export function consultaDaConfig(config: ConfigVisao): ConsultaC3 {
  const f = config.filtros;
  const c: ConsultaC3 = {};
  const empresa = uuid(unico(f.empresa));
  const cidade = unico(f.cidade);
  const filialId = uuid(unico(f.filial));
  const departamento = uuid(unico(f.departamento));
  if (empresa) c.empresa = empresa;
  if (cidade) c.cidade = cidade;
  if (filialId) c.filialId = filialId;
  if (departamento) c.departamento = departamento;
  return c;
}

function paraConsulta(config: ConfigVisao, c: ConsultaC3): ConsultaIndicadores {
  return {
    de: config.periodo.de,
    ate: config.periodo.ate,
    empresa: c.empresa ? [c.empresa] : undefined,
    cidade: c.cidade,
    filialId: c.filialId,
    departamento: c.departamento,
  };
}

type Rotulos = DadosVisao['rotulos'];

function anotar(rotulos: Rotulos, dim: DimensaoVisao, chave: string, rotulo: string) {
  const mapa = (rotulos[dim] ??= {});
  mapa[chave] ??= rotulo;
}

/** Chave e rótulo de uma dimensão numa linha da C3 (id quando a C3 manda). */
function dimensaoDaLinha(
  dim: DimensaoVisao,
  l: Partial<LinhaGasto & LinhaBloqueio>,
): { chave: string; rotulo: string } | null {
  const par = (chave: string | null | undefined, rotulo: string | null | undefined) =>
    chave ? { chave, rotulo: rotulo ?? chave } : null;
  switch (dim) {
    case 'mes':
      return par(l.mes, l.mes);
    case 'empresa':
      return par(l.empresaId ?? l.empresa, l.empresa);
    case 'cidade':
      return par(l.cidade, l.cidade);
    case 'filial':
      return par(l.filialId ?? l.filial, l.filial);
    case 'departamento':
      return par(l.departamentoId ?? l.departamento, l.departamento);
    case 'categoria':
      return par(l.categoria, l.categoria && ROTULO_CATEGORIA[l.categoria]);
    case 'combustivel':
      return par(l.combustivel, l.combustivel && ROTULO_COMBUSTIVEL[l.combustivel]);
    case 'frota':
      return par(l.frota, l.frota && ROTULO_FROTA[l.frota]);
    case 'regra':
      return par(l.regra, l.regraRotulo);
    case 'veiculo':
      return par(l.veiculoId ?? l.veiculo, l.veiculo);
    case 'condutor':
      // LGPD: só o nome (a C3 não manda documento)
      return par(l.condutorId ?? l.condutor, l.condutor);
  }
}

/** Converte as linhas da C3 em registros da tabela dinâmica. */
export function paraDados(
  config: ConfigVisao,
  agrupar: DimensaoVisao[],
  consulta: ConsultaC3,
  resposta: Gastos | Bloqueios,
  fixture: boolean,
): DadosVisao {
  const rotulos: Rotulos = {};
  const registros: Registro[] = resposta.linhas.map((linha) => {
    const l = linha as Partial<LinhaGasto & LinhaBloqueio>;
    const d: Registro['d'] = {};
    for (const dim of agrupar) {
      const v = dimensaoDaLinha(dim, l);
      d[dim] = v?.chave ?? SEM_VALOR;
      if (v) anotar(rotulos, dim, v.chave, v.rotulo);
    }
    return {
      d,
      valor: 'valor' in linha ? linha.valor : 0,
      litros: 'litros' in linha ? (linha.litros ?? 0) : 0,
      quantidade: linha.quantidade ?? 0,
    };
  });
  return {
    fonte: fonteDoIndicador(config.indicador),
    periodo: { ...config.periodo },
    agrupar,
    consulta,
    registros,
    rotulos,
    origem: 'origem' in resposta ? resposta.origem : null,
    fixture,
  };
}

export type ResultadoFonte =
  { ok: true; dados: DadosVisao } | { ok: false; motivo: 'indisponivel' | 'erro' };

export interface OpcoesFonte {
  /** Sessão simulada (dev/teste): sem a C3, usa a fixture sintética. */
  simulada: boolean;
}

type ApiC3 = Pick<IndicadoresApi, 'gastos' | 'bloqueios'>;

/** C3 ausente: 404 (rota ainda não existe) ou, na sessão simulada, API fora do ar. */
function semC3(erro: unknown, simulada: boolean): boolean {
  if (!(erro instanceof ApiError)) return false;
  return erro.status === 404 || (simulada && erro.status === 502);
}

async function buscar(
  api: ApiC3,
  config: ConfigVisao,
  agrupar: DimensaoVisao[],
  consulta: ConsultaC3,
  opcoes: OpcoesFonte,
): Promise<ResultadoFonte> {
  const fonte = fonteDoIndicador(config.indicador);
  const q = paraConsulta(config, consulta);
  try {
    const resposta =
      fonte === 'gastos' ? await api.gastos(q, agrupar) : await api.bloqueios(q, agrupar);
    return { ok: true, dados: paraDados(config, agrupar, consulta, resposta, false) };
  } catch (erro) {
    if (!semC3(erro, opcoes.simulada)) return { ok: false, motivo: 'erro' };
    if (!opcoes.simulada) return { ok: false, motivo: 'indisponivel' };
    const fixture = { de: config.periodo.de, ate: config.periodo.ate, ...consulta };
    const resposta =
      fonte === 'gastos'
        ? gastosSchema.parse(respostaGastosFixture(fixture, agrupar))
        : bloqueiosSchema.parse(respostaBloqueiosFixture(fixture, agrupar));
    return { ok: true, dados: paraDados(config, agrupar, consulta, resposta, true) };
  }
}

/** Dados da visão: o que a tabela, o gráfico e os checkboxes já filtrados precisam. */
export function carregarDados(
  api: ApiC3,
  config: ConfigVisao,
  opcoes: OpcoesFonte,
): Promise<ResultadoFonte> {
  return buscar(api, config, agruparDaConfig(config), consultaDaConfig(config), opcoes);
}

/**
 * Dados para os checkboxes de uma dimensão que a resposta principal não traz (sem filtro, ou
 * com filtro simples na C3): agrupa por ela e pelas outras com filtro, sem o filtro dela.
 */
export function carregarValores(
  api: ApiC3,
  config: ConfigVisao,
  dim: DimensaoVisao,
  opcoes: OpcoesFonte,
): Promise<ResultadoFonte> {
  const { [dim]: _, ...outros } = config.filtros;
  const semEla = { ...config, filtros: outros };
  const pedidas = new Set([...agruparDaConfig(semEla), dim]);
  const agrupar = dimensoesDoIndicador(config.indicador).filter((d) => pedidas.has(d));
  return buscar(api, semEla, agrupar, consultaDaConfig(semEla), opcoes);
}

/** Os dados servem para esta configuração sem pedir de novo à C3. */
export function dadosServem(dados: DadosVisao, config: ConfigVisao): boolean {
  return (
    dados.fonte === fonteDoIndicador(config.indicador) &&
    dados.periodo.de === config.periodo.de &&
    dados.periodo.ate === config.periodo.ate &&
    agruparDaConfig(config).every((d) => dados.agrupar.includes(d)) &&
    JSON.stringify(dados.consulta) === JSON.stringify(consultaDaConfig(config))
  );
}

/** A lista de checkboxes de `dim` pode sair destes dados (agrupados por ela, sem filtro simples). */
export function valoresServem(dados: DadosVisao, config: ConfigVisao, dim: DimensaoVisao) {
  const simples: Partial<Record<DimensaoVisao, keyof ConsultaC3>> = {
    empresa: 'empresa',
    cidade: 'cidade',
    filial: 'filialId',
    departamento: 'departamento',
  };
  const campo = simples[dim];
  return (
    dadosServem(dados, config) && dados.agrupar.includes(dim) && !(campo && dados.consulta[campo])
  );
}
