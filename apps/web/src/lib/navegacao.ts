// Menus da gestão (desktop) e do /campo. Itens filtrados por permissão; a página ainda
// checa no servidor (esconder link não é autorização).
import { can, type Role, type Scope } from '@frota/auth';
import type { NavItem } from '@frota/ui';
import { podeGerirWhatsapp, type Sessao } from './sessao';

/** Ícone do item na sidebar (o componente lucide é escolhido em components/casca). */
export type IconeMenu =
  | 'painel'
  | 'gastos'
  | 'bloqueios'
  | 'veiculos'
  | 'cadastro'
  | 'usuarios'
  | 'integracoes'
  | 'precos-rede'
  | 'fechamento'
  | 'conciliacao'
  | 'chamados'
  | 'antes-depois'
  | 'telao'
  | 'relatorios'
  | 'configuracoes'
  | 'metas'
  | 'diretoria';

export const SECOES_MENU = ['Visão geral', 'Operação', 'Financeiro', 'Dados e sistema'] as const;
export type SecaoMenu = (typeof SECOES_MENU)[number];

export interface ItemMenuGestao extends NavItem {
  icone: IconeMenu;
  secao: SecaoMenu;
}

interface ItemMenu extends ItemMenuGestao {
  /** Com lista, basta ter qualquer um dos escopos. */
  escopo?: Scope | readonly Scope[];
  /** Papéis que veem o item mesmo sem o escopo. */
  papeis?: Role[];
  /** Só estes papéis veem o item (além do escopo ou de `papeis`). */
  somentePapeis?: Role[];
  whatsapp?: boolean;
}

const MENU_GESTAO: ItemMenu[] = [
  {
    href: '/painel',
    rotulo: 'Painel',
    icone: 'painel',
    secao: 'Visão geral',
    escopo: 'painel:ler',
  },
  {
    href: '/gastos/total',
    rotulo: 'Gastos',
    icone: 'gastos',
    secao: 'Visão geral',
    escopo: 'painel:ler',
  },
  {
    href: '/bloqueios',
    rotulo: 'Bloqueios',
    icone: 'bloqueios',
    secao: 'Visão geral',
    escopo: 'painel:ler',
  },
  {
    href: '/antes-depois',
    rotulo: 'Antes × Depois',
    icone: 'antes-depois',
    secao: 'Visão geral',
    escopo: 'painel:ler',
  },
  {
    href: '/telao',
    rotulo: 'Telão da operação',
    icone: 'telao',
    secao: 'Visão geral',
    escopo: 'painel:ler',
  },
  {
    href: '/metas',
    rotulo: 'Metas e resultado',
    icone: 'metas',
    secao: 'Visão geral',
    escopo: 'painel:ler',
  },
  {
    href: '/filiais-nota',
    rotulo: 'Filiais e Nota da Frota',
    icone: 'metas',
    secao: 'Visão geral',
    escopo: 'painel:ler',
    somentePapeis: ['gestao_frota', 'diretoria'],
  },
  {
    href: '/diretoria',
    rotulo: 'Resumo da diretoria',
    icone: 'diretoria',
    secao: 'Visão geral',
    escopo: 'painel:ler',
    somentePapeis: ['diretoria', 'gestao_frota'],
  },
  {
    href: '/diretoria/ranking',
    rotulo: 'Melhores e piores filiais',
    icone: 'diretoria',
    secao: 'Visão geral',
    escopo: 'painel:ler',
    somentePapeis: ['diretoria', 'gestao_frota'],
  },
  {
    href: '/visao-personalizada',
    rotulo: 'Visão personalizada',
    icone: 'relatorios',
    secao: 'Visão geral',
    escopo: 'painel:ler',
    somentePapeis: ['gestao_frota', 'diretoria'],
  },
  {
    href: '/veiculos',
    rotulo: 'Veículos',
    icone: 'veiculos',
    secao: 'Operação',
    escopo: 'veiculos:ler',
  },
  {
    href: '/chamados',
    rotulo: 'Chamados',
    icone: 'chamados',
    secao: 'Operação',
    escopo: 'chamados:gerir',
  },
  {
    href: '/emprestimos',
    rotulo: 'Empréstimos',
    icone: 'veiculos',
    secao: 'Operação',
    somentePapeis: ['gestor_filial', 'gestao_frota', 'diretoria'],
  },
  {
    href: '/pessoas-senhas',
    rotulo: 'Pessoas e senhas',
    icone: 'usuarios',
    secao: 'Operação',
    escopo: 'acessos:resetar',
  },
  {
    href: '/cadastro',
    rotulo: 'Cadastro',
    icone: 'cadastro',
    secao: 'Operação',
    escopo: 'veiculos:editar',
    papeis: ['gestor_filial'],
  },
  {
    href: '/conciliacao',
    rotulo: 'Conciliação de km',
    icone: 'conciliacao',
    secao: 'Operação',
    escopo: 'painel:ler',
  },
  {
    href: '/relatorios',
    rotulo: 'Relatórios',
    icone: 'relatorios',
    secao: 'Financeiro',
    escopo: 'painel:ler',
  },
  {
    href: '/fechamento',
    rotulo: 'Fechamento mensal',
    icone: 'fechamento',
    secao: 'Financeiro',
    escopo: 'fechamento:gerar',
  },
  {
    href: '/precos-rede',
    rotulo: 'Preços da rede',
    icone: 'precos-rede',
    secao: 'Financeiro',
    escopo: 'painel:ler',
  },
  {
    href: '/importacao',
    rotulo: 'Integrações',
    icone: 'integracoes',
    secao: 'Dados e sistema',
    escopo: ['veiculos:editar', 'integracoes:gerir'],
  },
  {
    href: '/departamentos',
    rotulo: 'Departamentos',
    icone: 'configuracoes',
    secao: 'Dados e sistema',
    escopo: 'veiculos:editar',
  },
  {
    href: '/usuarios',
    rotulo: 'Usuários',
    icone: 'usuarios',
    secao: 'Dados e sistema',
    escopo: 'usuarios:gerir',
  },
  {
    href: '/configuracoes',
    rotulo: 'Configurações',
    icone: 'configuracoes',
    secao: 'Dados e sistema',
    whatsapp: true,
  },
];

/** Configurações: regras e cadastros (veiculos:editar) e/ou WhatsApp (TI e gestão de frota). */
export function hrefConfiguracoes(sessao: Sessao | null): string | null {
  if (can(sessao, 'veiculos:editar')) return '/configuracoes';
  return podeGerirWhatsapp(sessao) ? '/configuracoes/whatsapp' : null;
}

function temEscopo(sessao: Sessao | null, escopo: ItemMenu['escopo']): boolean {
  if (!escopo) return true;
  const lista: readonly Scope[] = typeof escopo === 'string' ? [escopo] : escopo;
  return lista.some((e) => can(sessao, e));
}

/** O papel da sessão está na lista (sem lista, qualquer papel). */
export function temPapel(sessao: Pick<Sessao, 'papeis'> | null, papeis?: readonly Role[]): boolean {
  return !papeis || (!!sessao && sessao.papeis.some((p) => papeis.includes(p)));
}

export function menuGestao(sessao: Sessao | null): ItemMenuGestao[] {
  const config = hrefConfiguracoes(sessao);
  const visivel = (i: ItemMenu) =>
    (temEscopo(sessao, i.escopo) || (i.papeis?.some((p) => sessao?.papeis.includes(p)) ?? false)) &&
    temPapel(sessao, i.somentePapeis);
  return MENU_GESTAO.filter((i) => (i.whatsapp ? config : visivel(i))).map(
    ({ href, rotulo, icone, secao, whatsapp }) => ({
      href: whatsapp ? config! : href,
      rotulo,
      icone,
      secao,
    }),
  );
}

/** Agrupa o menu nas seções da sidebar, na ordem de SECOES_MENU, sem seção vazia. */
export function agruparMenu(
  itens: ItemMenuGestao[],
): { secao: SecaoMenu; itens: ItemMenuGestao[] }[] {
  return SECOES_MENU.map((secao) => ({
    secao,
    itens: itens.filter((i) => i.secao === secao),
  })).filter((g) => g.itens.length > 0);
}

/** Título da página atual pelo menu (para o cabeçalho); fora do menu, `padrao`. */
export function tituloDaPagina(caminho: string, itens: NavItem[], padrao = 'FrotAI'): string {
  const ativo = itemAtivo(caminho, itens);
  return itens.find((i) => i.href === ativo)?.rotulo ?? padrao;
}

/** href do menu que corresponde ao caminho atual (prefixo mais longo). */
export function itemAtivo(caminho: string, itens: NavItem[]): string | undefined {
  return itens
    .filter((i) => caminho === i.href || caminho.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** Ícone da aba do /campo (o componente lucide é escolhido em components/campo/abas-campo). */
export type IconeCampo = 'inicio' | 'checklist' | 'postos' | 'chamados' | 'cadastro';

export interface ItemMenuCampo extends NavItem {
  icone: IconeCampo;
  /** Trava com o veículo bloqueado ou em aprovação (C2); a rota também redireciona. */
  travavel: boolean;
}

export const MENU_CAMPO: ItemMenuCampo[] = [
  { href: '/campo', rotulo: 'Início', icone: 'inicio', travavel: false },
  { href: '/campo/checklist', rotulo: 'Checklist', icone: 'checklist', travavel: false },
  { href: '/campo/postos', rotulo: 'Postos', icone: 'postos', travavel: true },
  { href: '/campo/chamado', rotulo: 'Chamados', icone: 'chamados', travavel: true },
  { href: '/campo/cadastro', rotulo: 'Cadastro', icone: 'cadastro', travavel: true },
];

/** Tela inicial pelo papel: só condutor vai para o PWA (/campo); o resto, para o painel. */
export function inicioPorSessao(sessao: Pick<Sessao, 'papeis'> | null): string {
  if (!sessao) return '/conta';
  return sessao.papeis.length > 0 && sessao.papeis.every((p) => p === 'condutor')
    ? '/campo'
    : '/painel';
}
