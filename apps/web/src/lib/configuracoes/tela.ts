// Carrega /configuracoes pela API. Cada seção (regras, tanques, checklist) carrega sozinha: se
// uma falhar, as outras continuam e a tela mostra o erro só onde faltou.
import type {
  ConfiguracoesApi,
  ListaTanques,
  ModeloChecklist,
  Regra,
  VersaoChecklist,
} from './api';

export const POR_PAGINA_TANQUES = 40;

export type Secao<T> = { ok: true; dados: T } | { ok: false; erro: string };

export interface BuscaConfiguracoes {
  aba?: string;
  tipo?: string;
  busca?: string;
  pagina?: string;
}

export const ABAS = ['regras', 'checklist', 'subunidades'] as const;
export type Aba = (typeof ABAS)[number];

export function lerAba(aba: string | undefined): Aba {
  return ABAS.find((a) => a === aba) ?? 'regras';
}

export function lerBuscaTanques(b: BuscaConfiguracoes): { busca?: string; pagina: number } {
  const busca = b.busca?.trim().slice(0, 50) || undefined;
  const n = Number(b.pagina);
  return { busca, pagina: Number.isInteger(n) && n > 0 ? n : 1 };
}

export interface TelaConfiguracoes {
  regras: Secao<{ geral: Regra | null; especificas: Regra[] }>;
  tanques: Secao<ListaTanques & { pagina: number; paginas: number; busca?: string }>;
  checklist: Secao<{ modelo: ModeloChecklist | null; versoes: VersaoChecklist[] }>;
}

const mensagem = (e: unknown) =>
  e instanceof Error && e.message ? e.message : 'Não foi possível carregar.';

async function secao<T>(fn: () => Promise<T>): Promise<Secao<T>> {
  try {
    return { ok: true, dados: await fn() };
  } catch (error) {
    return { ok: false, erro: mensagem(error) };
  }
}

/** A regra geral vigente (versão maior) e as específicas (filial/veículo) para a tabela. */
export function separarRegras(regras: Regra[]): { geral: Regra | null; especificas: Regra[] } {
  const gerais = regras.filter((r) => r.escopo === 'geral').sort((a, b) => b.versao - a.versao);
  return { geral: gerais[0] ?? null, especificas: regras.filter((r) => r.escopo !== 'geral') };
}

export async function carregarTelaConfiguracoes(
  api: Pick<
    ConfiguracoesApi,
    'regras' | 'tanquesVeiculos' | 'modeloChecklist' | 'versoesChecklist'
  >,
  b: BuscaConfiguracoes,
): Promise<TelaConfiguracoes> {
  const { busca, pagina } = lerBuscaTanques(b);
  const [regras, tanques, checklist] = await Promise.all([
    secao(async () => separarRegras(await api.regras())),
    secao(async () => {
      const lista = await api.tanquesVeiculos({ busca, pagina, porPagina: POR_PAGINA_TANQUES });
      return {
        ...lista,
        pagina,
        busca,
        paginas: Math.max(1, Math.ceil(lista.total / POR_PAGINA_TANQUES)),
      };
    }),
    secao(async () => {
      const modelo = await api.modeloChecklist();
      const versoes = modelo ? await api.versoesChecklist(modelo.codigo).catch(() => []) : [];
      return { modelo, versoes };
    }),
  ]);
  return { regras, tanques, checklist };
}

/** Link de outra página dos tanques, mantendo a aba e a busca. */
export function hrefTanques(busca: string | undefined, pagina: number): string {
  const q = new URLSearchParams({ aba: 'regras' });
  if (busca) q.set('busca', busca);
  if (pagina > 1) q.set('pagina', String(pagina));
  return `/configuracoes?${q}`;
}
