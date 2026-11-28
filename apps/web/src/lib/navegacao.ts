// Menus da gestão (desktop) e do /campo. Itens filtrados por permissão; a página ainda
// checa no servidor (esconder link não é autorização).
import { can, type Scope } from '@frota/auth';
import type { NavItem } from '@frota/ui';
import { podeGerirWhatsapp, type Sessao } from './sessao';

interface ItemMenu extends NavItem {
  escopo?: Scope;
  whatsapp?: boolean;
}

const MENU_GESTAO: ItemMenu[] = [
  { href: '/painel', rotulo: 'Painel', icone: '▦', escopo: 'painel:ler' },
  { href: '/veiculos', rotulo: 'Veículos', icone: '⛟', escopo: 'veiculos:ler' },
  { href: '/usuarios', rotulo: 'Usuários', icone: '☺', escopo: 'usuarios:gerir' },
  { href: '/importacao', rotulo: 'Integrações', icone: '⇅', escopo: 'painel:ler' },
  { href: '/fechamento', rotulo: 'Fechamento mensal', icone: '▤', escopo: 'fechamento:gerar' },
  { href: '/conciliacao', rotulo: 'Conciliação de km', icone: '⇄', escopo: 'painel:ler' },
  { href: '/chamados', rotulo: 'Chamados', icone: '✉', escopo: 'chamados:gerir' },
  { href: '/antes-depois', rotulo: 'Antes × Depois', icone: '◐', escopo: 'painel:ler' },
  { href: '/telao', rotulo: 'Telão da demo', icone: '▣', escopo: 'painel:ler' },
  { href: '/configuracoes/whatsapp', rotulo: 'Configurações', icone: '⚙', whatsapp: true },
];

export function menuGestao(sessao: Sessao | null): NavItem[] {
  return MENU_GESTAO.filter((i) =>
    i.whatsapp ? podeGerirWhatsapp(sessao) : !i.escopo || can(sessao, i.escopo),
  ).map(({ href, rotulo, icone }) => ({ href, rotulo, icone }));
}

/** href do menu que corresponde ao caminho atual (prefixo mais longo). */
export function itemAtivo(caminho: string, itens: NavItem[]): string | undefined {
  return itens
    .filter((i) => caminho === i.href || caminho.startsWith(`${i.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

export const MENU_CAMPO: NavItem[] = [
  { href: '/campo', rotulo: 'Início', icone: '⌂' },
  { href: '/campo/checklist', rotulo: 'Checklist', icone: '✓' },
  { href: '/campo/passagem', rotulo: 'Passagem', icone: '⇆' },
  { href: '/campo/chamado', rotulo: 'Chamados', icone: '✉' },
];
