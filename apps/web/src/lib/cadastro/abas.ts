// Abas do /cadastro (protótipo v14). Cada aba tem um arquivo próprio em
// components/cadastro/abas/; para acrescentar uma, inclua a entrada aqui e o componente em
// components/cadastro/abas/registro.tsx.
import { can } from '@frota/auth';
import type { Sessao } from '../sessao';
import { podeCorrigirFiliaisPostos } from './filiais-postos';

export interface AbaCadastro {
  id: string;
  rotulo: string;
  /** Abas de correção: só a gestão de frota (`veiculos:editar`). */
  soGestaoFrota: boolean;
  /** Exige também o papel gestao_frota (Filiais e Postos e preços, #70). */
  soPapelGestaoFrota?: boolean;
}

export const ABAS_CADASTRO: readonly AbaCadastro[] = [
  { id: 'novo', rotulo: 'Novo cadastro', soGestaoFrota: false },
  { id: 'pessoas', rotulo: 'Pessoas', soGestaoFrota: true },
  { id: 'veiculos', rotulo: 'Veículos', soGestaoFrota: true },
  { id: 'filiais', rotulo: 'Filiais', soGestaoFrota: true, soPapelGestaoFrota: true },
  { id: 'postos', rotulo: 'Postos e preços', soGestaoFrota: true, soPapelGestaoFrota: true },
];

type SessaoMin = Pick<Sessao, 'papeis' | 'roles' | 'scopes'> | null;

/** Correção de pessoas e veículos. */
export function podeCorrigir(sessao: SessaoMin): boolean {
  return can(sessao, 'veiculos:editar');
}

/** Novo cadastro: gestão de frota e o gestor de filial (só na própria filial; a API confere). */
export function podeCadastrar(sessao: SessaoMin): boolean {
  return podeCorrigir(sessao) || (sessao?.papeis.includes('gestor_filial') ?? false);
}

export function abasVisiveis(sessao: SessaoMin): AbaCadastro[] {
  if (!podeCadastrar(sessao)) return [];
  return ABAS_CADASTRO.filter(
    (a) =>
      (!a.soGestaoFrota || podeCorrigir(sessao)) &&
      (!a.soPapelGestaoFrota || podeCorrigirFiliaisPostos(sessao)),
  );
}

/** Aba pedida na URL, se visível; senão a primeira. */
export function abaAtiva(pedida: string | undefined, visiveis: AbaCadastro[]): string {
  return visiveis.find((a) => a.id === pedida)?.id ?? visiveis[0]?.id ?? 'novo';
}

/** Página da lista (1 em diante) a partir do `?pagina=`. */
export function lerPagina(valor: string | undefined): number {
  const n = Number(valor);
  return Number.isInteger(n) && n > 0 ? n : 1;
}

/** Link da aba preservando só o que a aba usa. */
export function hrefAba(id: string, extra: Record<string, string | number | undefined> = {}) {
  const q = new URLSearchParams({ aba: id });
  for (const [k, v] of Object.entries(extra)) if (v !== undefined && v !== '') q.set(k, String(v));
  return `/cadastro?${q}`;
}
