import { describe, expect, it } from 'vitest';
import {
  MENU_CAMPO,
  agruparMenu,
  areaAtiva,
  hrefConfiguracoes,
  inicioPorSessao,
  itemAtivo,
  menuGestao,
  temPapel,
  tituloDaPagina,
} from './navegacao';
import { sessaoSimulada } from './sessao';

const hrefs = (papel: string) => menuGestao(sessaoSimulada(papel, {})).map((i) => i.href);

// Menu por nível (#127): a matriz da issue decide o que cada nível vê. A página ainda confere
// no servidor; aqui é só o que aparece na sidebar.
const MENU_POR_NIVEL: Record<string, string[]> = {
  condutor: [],
  gestor_filial: [
    '/painel',
    '/gastos/total',
    '/bloqueios',
    '/painel/economia',
    '/assistente',
    '/dashboards',
    '/veiculos',
    '/chamados',
    '/emprestimos',
    '/pessoas-senhas',
    '/metas',
    '/telao',
    '/conciliacao',
    '/relatorios',
    '/precos-rede',
  ],
  gestao_frota: [
    '/painel',
    '/gastos/total',
    '/bloqueios',
    '/painel/economia',
    '/visao-personalizada',
    '/assistente',
    '/dashboards',
    '/veiculos',
    '/chamados',
    '/emprestimos',
    '/pessoas-senhas',
    '/cadastro',
    '/departamentos',
    '/metas',
    '/filiais-nota',
    '/diretoria',
    '/diretoria/ranking',
    '/antes-depois',
    '/telao',
    '/conciliacao',
    '/relatorios',
    '/fechamento',
    '/precos-rede',
    '/importacao',
    '/usuarios',
    '/configuracoes',
  ],
  diretoria: [
    '/painel',
    '/gastos/total',
    '/bloqueios',
    '/painel/economia',
    '/assistente',
    '/dashboards',
    '/veiculos',
    '/metas',
    '/filiais-nota',
    '/diretoria',
    '/diretoria/ranking',
    '/antes-depois',
    '/telao',
    '/conciliacao',
    '/relatorios',
    '/fechamento',
  ],
};

describe('menuGestao', () => {
  it.each(Object.entries(MENU_POR_NIVEL))('menu do nível %s', (papel, esperado) => {
    expect(hrefs(papel)).toEqual(esperado);
  });

  it('cada função da matriz aparece só para os níveis certos', () => {
    const ve = (papel: string, href: string) => hrefs(papel).includes(href);
    // Painel, gastos e bloqueios; metas; custo por km (economia)
    for (const href of ['/painel', '/gastos/total', '/bloqueios', '/metas', '/painel/economia']) {
      expect(['gestor_filial', 'gestao_frota', 'diretoria'].every((p) => ve(p, href))).toBe(true);
      expect(ve('condutor', href)).toBe(false);
    }
    // Tratar chamados no quadro e trocar a senha de alguém: os dois gestores
    for (const href of ['/chamados', '/pessoas-senhas', '/emprestimos']) {
      expect(ve('gestor_filial', href) && ve('gestao_frota', href)).toBe(true);
      expect(ve('diretoria', href)).toBe(false);
    }
    // Cadastrar, corrigir, regras e departamentos, visão própria, usuários e integrações
    for (const href of [
      '/cadastro',
      '/departamentos',
      '/visao-personalizada',
      '/usuarios',
      '/importacao',
      '/configuracoes',
    ]) {
      expect(['condutor', 'gestor_filial', 'diretoria'].some((p) => ve(p, href))).toBe(false);
      expect(ve('gestao_frota', href)).toBe(true);
    }
    // Melhores e piores filiais, antes x depois: gestor de frota e diretoria
    for (const href of ['/diretoria/ranking', '/filiais-nota', '/antes-depois']) {
      expect(ve('gestao_frota', href) && ve('diretoria', href)).toBe(true);
      expect(ve('gestor_filial', href)).toBe(false);
    }
    // Postos: sem a diretoria; fechamento: gestor de frota e diretoria
    expect(ve('diretoria', '/precos-rede')).toBe(false);
    expect(ve('gestor_filial', '/fechamento')).toBe(false);
  });

  it('papel legado do #127 cai no gestor de frota só na sessão simulada (cookie inválido)', () => {
    // a sessão simulada troca papel desconhecido pelo padrão; no Logto ele não teria escopo
    expect(hrefs('admin_ti')).toEqual(MENU_POR_NIVEL.gestao_frota);
  });

  it('temPapel', () => {
    expect(temPapel(null, ['diretoria'])).toBe(false);
    expect(temPapel(null)).toBe(true);
  });

  it('Configurações abre nas regras para o gestor de frota; sem sessão, nada', () => {
    expect(hrefConfiguracoes(sessaoSimulada('gestao_frota', {}))).toBe('/configuracoes');
    expect(hrefConfiguracoes(sessaoSimulada('diretoria', {}))).toBeNull();
    expect(hrefConfiguracoes(null)).toBeNull();
    expect(menuGestao(null)).toEqual([]);
  });
});

describe('agruparMenu', () => {
  it('agrupa nas cinco áreas do trilho, na ordem, e cada item tem ícone', () => {
    const menu = menuGestao(sessaoSimulada('gestao_frota', {}));
    const grupos = agruparMenu(menu);
    expect(grupos.map((g) => g.secao)).toEqual([
      'Painel',
      'Gestão',
      'Resultados',
      'Financeiro',
      'Configuração',
    ]);
    const hrefsDa = (secao: string) =>
      grupos.find((g) => g.secao === secao)!.itens.map((i) => i.href);
    expect(hrefsDa('Painel')).toEqual([
      '/painel',
      '/gastos/total',
      '/bloqueios',
      '/painel/economia',
      '/visao-personalizada',
      '/assistente',
      '/dashboards',
    ]);
    expect(hrefsDa('Gestão')).toEqual([
      '/veiculos',
      '/chamados',
      '/emprestimos',
      '/pessoas-senhas',
      '/cadastro',
      '/departamentos',
    ]);
    expect(hrefsDa('Resultados')).toEqual([
      '/metas',
      '/filiais-nota',
      '/diretoria',
      '/diretoria/ranking',
      '/antes-depois',
      '/telao',
    ]);
    expect(hrefsDa('Financeiro')).toEqual([
      '/conciliacao',
      '/relatorios',
      '/fechamento',
      '/precos-rede',
    ]);
    expect(hrefsDa('Configuração')).toEqual(['/importacao', '/usuarios', '/configuracoes']);
    expect(grupos.flatMap((g) => g.itens)).toHaveLength(menu.length);
  });

  it('não mostra área vazia (sem item visível para o perfil)', () => {
    const grupos = agruparMenu([
      { href: '/painel', rotulo: 'Painel', icone: 'painel', secao: 'Painel' },
      { href: '/usuarios', rotulo: 'Usuários', icone: 'usuarios', secao: 'Configuração' },
    ]);
    expect(grupos.map((g) => g.secao)).toEqual(['Painel', 'Configuração']);
    expect(agruparMenu([])).toEqual([]);
    const condutor = agruparMenu(menuGestao(sessaoSimulada('condutor', {})));
    expect(condutor.every((g) => g.itens.length > 0)).toBe(true);
  });
});

describe('areaAtiva', () => {
  it('área do item da rota; fora do menu, a primeira visível', () => {
    const menu = menuGestao(sessaoSimulada('gestao_frota', {}));
    expect(areaAtiva('/veiculos/QBX4F21', menu)).toBe('Gestão');
    expect(areaAtiva('/painel/economia', menu)).toBe('Painel');
    expect(areaAtiva('/diretoria/ranking', menu)).toBe('Resultados');
    expect(areaAtiva('/configuracoes/whatsapp', menu)).toBe('Configuração');
    expect(areaAtiva('/pessoas/1', menu)).toBe('Painel');
    expect(areaAtiva('/painel', [])).toBeUndefined();
  });
});

describe('tituloDaPagina', () => {
  it('usa o rótulo do item ativo e cai no padrão fora do menu', () => {
    const itens = [
      { href: '/painel', rotulo: 'Painel' },
      { href: '/veiculos', rotulo: 'Veículos' },
    ];
    expect(tituloDaPagina('/veiculos/QBX4F21', itens)).toBe('Veículos');
    expect(tituloDaPagina('/pessoas/1', itens)).toBe('FrotAI');
    expect(tituloDaPagina('/pessoas/1', itens, 'Pessoa')).toBe('Pessoa');
  });
});

describe('itemAtivo', () => {
  it('usa o prefixo mais longo', () => {
    const itens = [
      { href: '/campo', rotulo: 'a' },
      { href: '/campo/checklist', rotulo: 'b' },
    ];
    expect(itemAtivo('/campo/checklist/concluir', itens)).toBe('/campo/checklist');
    expect(itemAtivo('/campo', itens)).toBe('/campo');
    expect(itemAtivo('/campoX', itens)).toBeUndefined();
  });
  it('menu do campo: 5 abas fixas, sem "Peguei/devolvi"; Postos, Chamados e Cadastro travam', () => {
    expect(MENU_CAMPO.map((i) => i.href)).toEqual([
      '/campo',
      '/campo/checklist',
      '/campo/postos',
      '/campo/chamado',
      '/campo/cadastro',
    ]);
    expect(MENU_CAMPO.filter((i) => i.travavel).map((i) => i.rotulo)).toEqual([
      'Postos',
      'Chamados',
      'Cadastro',
    ]);
  });
});

describe('inicioPorSessao', () => {
  it('só condutor vai para o /campo; gestão e mistos vão para o painel', () => {
    expect(inicioPorSessao({ papeis: ['condutor'] })).toBe('/campo');
    expect(inicioPorSessao({ papeis: ['gestao_frota'] })).toBe('/painel');
    expect(inicioPorSessao({ papeis: ['condutor', 'gestor_filial'] })).toBe('/painel');
    expect(inicioPorSessao({ papeis: [] })).toBe('/painel');
    expect(inicioPorSessao(null)).toBe('/conta');
  });
});
