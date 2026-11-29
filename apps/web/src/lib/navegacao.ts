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
  { href: '/precos-rede', rotulo: 'Preços da rede', icone: '⛽', escopo: 'painel:ler' },
  { href: '/importacao', rotulo: 'Integrações', icone: '⇅', escopo: 'painel:ler' },
  { href: '/fechamento', rotulo: 'Fechamento mensal', icone: '▤', escopo: 'fechamento:gerar' },
  { href: '/conciliacao', rotulo: 'Conciliação de km', icone: '⇄', escopo: 'painel:ler' },
  { href: '/chamados', rotulo: 'Chamados', icone: '✉', escopo: 'chamados:gerir' },
  { href: '/antes-depois', rotulo: 'Antes × Depois', icone: '◐', escopo: 'painel:ler' },
  { href: '/telao', rotulo: 'Telão da demo', icone: '▣', escopo: 'painel:ler' },
  { href: '/configuracoes', rotulo: 'Configurações', icone: '⚙', whatsapp: true },
];

/** Configurações: regras e cadastros (veiculos:editar) e/ou WhatsApp (TI e gestão de frota). */
export function hrefConfiguracoes(sessao: Sessao | null): string | null {
  if (can(sessao, 'veiculos:editar')) return '/configuracoes';
  return podeGerirWhatsapp(sessao) ? '/configuracoes/whatsapp' : null;
}

export function menuGestao(sessao: Sessao | null): NavItem[] {
  const config = hrefConfiguracoes(sessao);
  return MENU_GESTAO.filter((i) => (i.whatsapp ? config : !i.escopo || can(sessao, i.escopo))).map(
    ({ href, rotulo, icone, whatsapp }) => ({ href: whatsapp ? config! : href, rotulo, icone }),
  );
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
  { href: '/campo/passagem', rotulo: 'Peguei/devolvi', icone: '⇆' },
  { href: '/campo/chamado', rotulo: 'Chamados', icone: '✉' },
];

/** Tela inicial pelo papel: só condutor vai para o PWA (/campo); o resto, para o painel. */
export function inicioPorSessao(sessao: Pick<Sessao, 'papeis'> | null): string {
  if (!sessao) return '/conta';
  return sessao.papeis.length > 0 && sessao.papeis.every((p) => p === 'condutor')
    ? '/campo'
    : '/painel';
}
