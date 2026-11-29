// Menus da gestão (desktop) e do /campo. Itens filtrados por permissão; a página ainda
// checa no servidor (esconder link não é autorização).
import { can, podeFuncao, type Funcao, type Role, type Scope } from '@frota/auth';
import { PAPEIS_ASSISTENTE, PAPEIS_DASHBOARD } from '@frota/domain';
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
  | 'diretoria'
  | 'economia'
  | 'departamentos'
  | 'assistente'
  | 'dashboards';

/** Áreas do trilho de ícones da sidebar, na ordem; cada uma abre o painel com os sub-itens. */
export const SECOES_MENU = [
  'Painel',
  'Gestão',
  'Resultados',
  'Financeiro',
  'Configuração',
] as const;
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
  /** Linha da matriz de acesso que depende só do nível (`podeFuncao`, #127). */
  funcao?: Funcao;
  whatsapp?: boolean;
}

const MENU_GESTAO: ItemMenu[] = [
  {
    href: '/painel',
    rotulo: 'Painel',
    icone: 'painel',
    secao: 'Painel',
    escopo: 'painel:ler',
  },
  {
    href: '/gastos/total',
    rotulo: 'Gastos',
    icone: 'gastos',
    secao: 'Painel',
    escopo: 'painel:ler',
  },
  {
    href: '/bloqueios',
    rotulo: 'Bloqueios',
    icone: 'bloqueios',
    secao: 'Painel',
    escopo: 'painel:ler',
  },
  {
    href: '/painel/economia',
    rotulo: 'Economia',
    icone: 'economia',
    secao: 'Painel',
    escopo: 'painel:ler',
  },
  {
    href: '/visao-personalizada',
    rotulo: 'Visão personalizada',
    icone: 'relatorios',
    secao: 'Painel',
    escopo: 'painel:ler',
    funcao: 'visao_propria',
  },
  {
    href: '/assistente',
    rotulo: 'Assistente',
    icone: 'assistente',
    secao: 'Painel',
    // gestor de departamento, gestor de frota e diretoria (o Operacional não usa o assistente)
    somentePapeis: [...PAPEIS_ASSISTENTE],
  },
  {
    href: '/dashboards',
    rotulo: 'Dashboards',
    icone: 'dashboards',
    secao: 'Painel',
    // os mesmos do assistente: os widgets vêm de lá (#107)
    somentePapeis: [...PAPEIS_DASHBOARD],
  },
  {
    href: '/veiculos',
    rotulo: 'Veículos',
    icone: 'veiculos',
    secao: 'Gestão',
    escopo: 'veiculos:ler',
    // o Operacional vê só os seus veículos, no /campo
    somentePapeis: ['gestor_filial', 'gestao_frota', 'diretoria'],
  },
  {
    href: '/chamados',
    rotulo: 'Chamados',
    icone: 'chamados',
    secao: 'Gestão',
    escopo: 'chamados:gerir',
  },
  {
    href: '/emprestimos',
    rotulo: 'Empréstimos',
    icone: 'veiculos',
    secao: 'Gestão',
    funcao: 'pedir_emprestimo',
  },
  {
    href: '/pessoas-senhas',
    rotulo: 'Pessoas e senhas',
    icone: 'usuarios',
    secao: 'Gestão',
    escopo: 'acessos:resetar',
  },
  {
    href: '/cadastro',
    rotulo: 'Cadastro',
    icone: 'cadastro',
    secao: 'Gestão',
    escopo: 'veiculos:editar',
  },
  {
    href: '/departamentos',
    rotulo: 'Departamentos',
    icone: 'departamentos',
    secao: 'Gestão',
    escopo: 'veiculos:editar',
  },
  {
    href: '/metas',
    rotulo: 'Metas e resultado',
    icone: 'metas',
    secao: 'Resultados',
    escopo: 'painel:ler',
  },
  {
    href: '/filiais-nota',
    rotulo: 'Filiais e Nota da Frota',
    icone: 'metas',
    secao: 'Resultados',
    escopo: 'painel:ler',
    funcao: 'ranking_filiais',
  },
  {
    href: '/diretoria',
    rotulo: 'Resumo da diretoria',
    icone: 'diretoria',
    secao: 'Resultados',
    escopo: 'painel:ler',
    somentePapeis: ['diretoria', 'gestao_frota'],
  },
  {
    href: '/diretoria/ranking',
    rotulo: 'Melhores e piores filiais',
    icone: 'diretoria',
    secao: 'Resultados',
    escopo: 'painel:ler',
    funcao: 'ranking_filiais',
  },
  {
    href: '/antes-depois',
    rotulo: 'Antes × Depois',
    icone: 'antes-depois',
    secao: 'Resultados',
    escopo: 'painel:ler',
    funcao: 'antes_depois',
  },
  {
    href: '/telao',
    rotulo: 'Telão da operação',
    icone: 'telao',
    secao: 'Resultados',
    escopo: 'painel:ler',
  },
  {
    href: '/conciliacao',
    rotulo: 'Conciliação de km',
    icone: 'conciliacao',
    secao: 'Financeiro',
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
    // o gestor de frota gera e fecha; a diretoria vê, aprova e reabre
    escopo: ['fechamento:gerar', 'fechamento:aprovar'],
  },
  {
    href: '/precos-rede',
    rotulo: 'Preços da rede',
    icone: 'precos-rede',
    secao: 'Financeiro',
    // postos: a diretoria fica de fora (#127)
    escopo: 'abastecimentos:ler',
    somentePapeis: ['gestor_filial', 'gestao_frota'],
  },
  {
    href: '/importacao',
    rotulo: 'Integrações',
    icone: 'integracoes',
    secao: 'Configuração',
    escopo: ['veiculos:editar', 'integracoes:gerir'],
  },
  {
    href: '/usuarios',
    rotulo: 'Usuários',
    icone: 'usuarios',
    secao: 'Configuração',
    escopo: 'usuarios:gerir',
  },
  {
    href: '/configuracoes',
    rotulo: 'Configurações',
    icone: 'configuracoes',
    secao: 'Configuração',
    whatsapp: true,
  },
];

/** Configurações: regras e cadastros (veiculos:editar) e WhatsApp, os dois do gestor de frota. */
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
    temPapel(sessao, i.somentePapeis) &&
    (!i.funcao || podeFuncao(sessao?.papeis, i.funcao));
  return MENU_GESTAO.filter((i) => (i.whatsapp ? config : visivel(i))).map(
    ({ href, rotulo, icone, secao, whatsapp }) => ({
      href: whatsapp ? config! : href,
      rotulo,
      icone,
      secao,
    }),
  );
}

/**
 * Agrupa o menu nas áreas do trilho, na ordem de SECOES_MENU. Área sem item visível para o
 * perfil não aparece.
 */
export function agruparMenu(
  itens: ItemMenuGestao[],
): { secao: SecaoMenu; itens: ItemMenuGestao[] }[] {
  return SECOES_MENU.map((secao) => ({
    secao,
    itens: itens.filter((i) => i.secao === secao),
  })).filter((g) => g.itens.length > 0);
}

/**
 * Área do trilho da página atual (a do item ativo). Fora do menu (ex.: /pessoas/1), a primeira
 * área visível.
 */
export function areaAtiva(caminho: string, itens: ItemMenuGestao[]): SecaoMenu | undefined {
  const ativo = itemAtivo(caminho, itens);
  return itens.find((i) => i.href === ativo)?.secao ?? agruparMenu(itens)[0]?.secao;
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
