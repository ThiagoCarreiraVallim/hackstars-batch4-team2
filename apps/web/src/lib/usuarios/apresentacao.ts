import { ROLES, ROLE_LABELS } from '@frota/auth';

/** Opções do seletor de perfis, na ordem do PLANNING §5. */
export const OPCOES_PAPEL = ROLES.map((valor) => ({ valor, rotulo: ROLE_LABELS[valor] }));

export const TAMANHO_PAGINA = 20;

export const AVISOS: Record<string, string> = {
  criado: 'Usuário criado.',
  atualizado: 'Usuário atualizado.',
};

/** Link da lista preservando a busca. */
export function hrefLista(busca: string | undefined, pagina: number): string {
  const q = new URLSearchParams();
  if (busca) q.set('busca', busca);
  if (pagina > 1) q.set('pagina', String(pagina));
  const texto = q.toString();
  return texto ? `/usuarios?${texto}` : '/usuarios';
}

/** Número da página vindo da URL: inteiro ≥ 1, senão 1. */
export function lerPagina(valor: string | undefined): number {
  const n = Number(valor);
  return Number.isInteger(n) && n >= 1 ? n : 1;
}
