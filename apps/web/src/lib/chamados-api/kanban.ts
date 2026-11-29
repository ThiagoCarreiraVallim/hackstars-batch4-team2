// Regras de tela do kanban de chamados (gKan): ordem dos cartões, selo de prazo, filtros da
// URL e as três consultas à API. Sem React, para testar sem DOM.
import type { Role } from '@frota/auth';
import { situacaoPrazo, type EtapaKanban } from '@frota/domain';
import { ZodError } from 'zod';
import { dentroDoFiltroGlobal, type UnidadeOpcao } from '../filtro-global/cascata';
import { lerFiltroGlobal, paresFiltroGlobal } from '../filtro-global/estado';
import { ApiError, type Chamado, type ChamadosApi, type FiltrosChamados } from './api';

export const ROTULO_CANAL: Record<Chamado['canal'], string> = {
  whatsapp: 'WhatsApp',
  formulario: 'App',
  web: 'Web',
};

export const COLUNAS_KANBAN: { etapa: EtapaKanban; titulo: string; vazio: string }[] = [
  { etapa: 'novo', titulo: 'Novos', vazio: 'Nenhum chamado novo.' },
  { etapa: 'em_tratamento', titulo: 'Em tratamento', vazio: 'Nenhum chamado em tratamento.' },
  {
    etapa: 'resolvido',
    titulo: 'Resolvidos',
    vazio: 'Nenhum chamado resolvido nos últimos 30 dias.',
  },
];

/** Resolvidos aparecem só nos últimos 30 dias, 20 por vez ("ver mais" soma outra página). */
export const DIAS_RESOLVIDOS = 30;
export const RESOLVIDOS_POR_PAGINA = 20;
/** Novos e em tratamento vêm todos (o máximo da API). */
export const LIMITE_ABERTOS = 500;

const DIA_MS = 24 * 60 * 60 * 1000;

/** Reabrir um resolvido é decisão da gestão de frota (o admin de TI também pode). */
const PAPEIS_REABRIR: readonly Role[] = ['gestao_frota', 'admin_ti'];

export function podeReabrirChamado(sessao: { papeis: readonly Role[] } | null): boolean {
  return !!sessao && sessao.papeis.some((p) => PAPEIS_REABRIR.includes(p));
}

/** Filtro de filial e departamento: só para a gestão de frota. */
export function podeFiltrarChamados(sessao: { papeis: readonly Role[] } | null): boolean {
  return !!sessao && sessao.papeis.includes('gestao_frota');
}

export function situacaoDoChamado(
  c: Pick<Chamado, 'etapa' | 'prazoEm'>,
  agora: Date,
): ReturnType<typeof situacaoPrazo> {
  return situacaoPrazo({ etapa: c.etapa, prazoEm: new Date(c.prazoEm), agora });
}

/** Atrasados primeiro; depois os abertos mais recentemente. */
export function ordenarChamados<T extends Pick<Chamado, 'etapa' | 'prazoEm' | 'abertoEm'>>(
  chamados: readonly T[],
  agora: Date,
): T[] {
  const atrasado = (c: T) => (situacaoDoChamado(c, agora) === 'atrasado' ? 0 : 1);
  return [...chamados].sort(
    (a, b) =>
      atrasado(a) - atrasado(b) || new Date(b.abertoEm).getTime() - new Date(a.abertoEm).getTime(),
  );
}

export interface SeloPrazo {
  texto: string;
  variante: 'critico' | 'atencao' | 'neutro';
}

export function seloPrazo(
  c: Pick<Chamado, 'etapa' | 'prazoEm' | 'prazoDias'>,
  agora: Date,
): SeloPrazo {
  const situacao = situacaoDoChamado(c, agora);
  if (situacao === 'atrasado') return { texto: 'Atrasado', variante: 'critico' };
  const prazo = `Prazo de ${c.prazoDias} ${c.prazoDias === 1 ? 'dia' : 'dias'}`;
  return situacao === 'vence_hoje'
    ? { texto: `${prazo} · vence hoje`, variante: 'atencao' }
    : { texto: prazo, variante: 'neutro' };
}

export function nomeDaCategoria(c: Pick<Chamado, 'categoria' | 'categoriaNome'>): string {
  return c.categoriaNome ?? c.categoria;
}

export function nomeDoAutor(c: Pick<Chamado, 'autor' | 'abertoPor'>): string {
  return c.autor?.nome ?? c.abertoPor;
}

/** SHA-256 curto para a tabela (o completo vai no tooltip). */
export function codigoCurto(sha256: string): string {
  return sha256.slice(0, 12);
}

export type AbaChamados = 'chamados' | 'os';

export interface FiltrosPagina {
  aba: AbaChamados;
  /** Empresas, unidade e setor do filtro global do topo (lib/filtro-global). */
  empresas: string[];
  filial?: string;
  departamento?: string;
  soAtrasados: boolean;
  /** Páginas extras de resolvidos ("ver mais"). */
  mais: number;
}

type Busca = Record<string, string | string[] | undefined>;

const primeiro = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export function lerFiltrosPagina(busca: Busca): FiltrosPagina {
  const mais = Number.parseInt(primeiro(busca.mais) ?? '0', 10);
  const global = lerFiltroGlobal(busca);
  return {
    aba: primeiro(busca.aba) === 'os' ? 'os' : 'chamados',
    empresas: global.empresas,
    filial: global.filialId,
    departamento: global.departamento,
    soAtrasados: primeiro(busca.atrasados) === '1',
    mais: Number.isFinite(mais) ? Math.min(Math.max(mais, 0), 20) : 0,
  };
}

/** URL de `/chamados` com os filtros atuais trocados por `mudancas` (vazio/0/false some). */
export function hrefChamados(atual: FiltrosPagina, mudancas: Partial<FiltrosPagina> = {}): string {
  const f = { ...atual, ...mudancas };
  const q = new URLSearchParams();
  if (f.aba === 'os') q.set('aba', 'os');
  for (const [k, v] of paresFiltroGlobal({
    empresas: f.empresas,
    filialId: f.filial,
    departamento: f.departamento,
  })) {
    q.set(k, v);
  }
  if (f.soAtrasados) q.set('atrasados', '1');
  if (f.mais > 0) q.set('mais', String(f.mais));
  const texto = q.toString();
  return texto ? `/chamados?${texto}` : '/chamados';
}

export function limiteResolvidos(mais: number): number {
  return RESOLVIDOS_POR_PAGINA * (mais + 1);
}

/** As três consultas do kanban. Pede um a mais nos resolvidos para saber se há "ver mais". */
export function consultasKanban(
  f: FiltrosPagina,
  agora: Date,
  podeFiltrar: boolean,
): Record<EtapaKanban, FiltrosChamados> {
  const comuns: FiltrosChamados = {
    ...(f.soAtrasados ? { atrasado: true } : {}),
    ...(podeFiltrar && f.filial ? { filialId: f.filial } : {}),
    ...(podeFiltrar && f.departamento ? { departamentoId: f.departamento } : {}),
  };
  return {
    novo: { ...comuns, etapa: 'novo', limite: LIMITE_ABERTOS },
    em_tratamento: { ...comuns, etapa: 'em_tratamento', limite: LIMITE_ABERTOS },
    resolvido: {
      ...comuns,
      etapa: 'resolvido',
      desde: new Date(agora.getTime() - DIAS_RESOLVIDOS * DIA_MS),
      limite: limiteResolvidos(f.mais) + 1,
    },
  };
}

export interface DadosKanban {
  colunas: Record<EtapaKanban, Chamado[]>;
  /** Há mais resolvidos além do limite atual. */
  maisResolvidos: boolean;
}

export type ResultadoKanban = { ok: true; dados: DadosKanban } | { ok: false; erro: string };

/**
 * Busca as três colunas. Falha da API ou resposta fora do contrato vira o cartão de erro.
 * A API não filtra por empresa: com empresa escolhida no topo (e sem unidade), os chamados ficam
 * só os das unidades dessas empresas (`unidades` diz a empresa de cada unidade).
 */
export async function carregarKanban(
  api: Pick<ChamadosApi, 'listar'>,
  f: FiltrosPagina,
  agora: Date,
  podeFiltrar: boolean,
  unidades: readonly UnidadeOpcao[] = [],
): Promise<ResultadoKanban> {
  const consultas = consultasKanban(f, agora, podeFiltrar);
  const porEmpresa = podeFiltrar && f.empresas.length > 0 && !f.filial;
  const noRecorte = (lista: Chamado[]) =>
    porEmpresa
      ? lista.filter((c) =>
          dentroDoFiltroGlobal({ filialId: c.filialId }, { empresas: f.empresas }, unidades),
        )
      : lista;
  try {
    const [novo, emTratamento, resolvido] = (
      await Promise.all([
        api.listar(consultas.novo),
        api.listar(consultas.em_tratamento),
        api.listar(consultas.resolvido),
      ])
    ).map(noRecorte) as [Chamado[], Chamado[], Chamado[]];
    const limite = limiteResolvidos(f.mais);
    return {
      ok: true,
      dados: {
        colunas: {
          novo: ordenarChamados(novo, agora),
          em_tratamento: ordenarChamados(emTratamento, agora),
          resolvido: ordenarChamados(resolvido.slice(0, limite), agora),
        },
        maisResolvidos: resolvido.length > limite,
      },
    };
  } catch (error) {
    if (error instanceof ApiError) return { ok: false, erro: error.message };
    if (error instanceof ZodError) {
      return { ok: false, erro: 'A API respondeu fora do formato esperado.' };
    }
    throw error;
  }
}
