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

describe('menuGestao', () => {
  it('gestão de frota vê tudo, inclusive Configurações (regras e cadastros)', () => {
    expect(hrefs('gestao_frota')).toContain('/configuracoes');
    expect(hrefs('gestao_frota')).toContain('/fechamento');
    expect(hrefs('gestao_frota')).toContain('/precos-rede');
  });

  it('metas para quem lê painel; Nota da Frota e diretoria só para gestão de frota e diretoria', () => {
    expect(hrefs('gestor_filial')).toContain('/metas');
    expect(hrefs('gestor_filial')).not.toContain('/filiais-nota');
    expect(hrefs('gestor_filial')).not.toContain('/diretoria');
    for (const papel of ['gestao_frota', 'diretoria']) {
      expect(hrefs(papel)).toEqual(
        expect.arrayContaining(['/metas', '/filiais-nota', '/diretoria', '/diretoria/ranking']),
      );
    }
    expect(hrefs('financeiro')).not.toContain('/diretoria/ranking');
    expect(temPapel(null, ['diretoria'])).toBe(false);
    expect(temPapel(null)).toBe(true);
  });

  it('visão personalizada só para gestão de frota e diretoria', () => {
    expect(hrefs('gestao_frota')).toContain('/visao-personalizada');
    expect(hrefs('diretoria')).toContain('/visao-personalizada');
    for (const papel of ['gestor_filial', 'condutor', 'financeiro', 'admin_ti']) {
      expect(hrefs(papel)).not.toContain('/visao-personalizada');
    }
  });

  it('Assistente para gestão, diretoria, financeiro e TI; condutor e prestador não (#106)', () => {
    for (const papel of ['gestor_filial', 'gestao_frota', 'diretoria', 'financeiro', 'admin_ti'])
      expect(hrefs(papel)).toContain('/assistente');
    expect(hrefs('condutor')).not.toContain('/assistente');
    expect(hrefs('prestador')).not.toContain('/assistente');
  });

  it('Dashboards para os mesmos papéis do assistente (#107)', () => {
    for (const papel of ['gestor_filial', 'gestao_frota', 'diretoria', 'financeiro', 'admin_ti'])
      expect(hrefs(papel)).toContain('/dashboards');
    expect(hrefs('condutor')).not.toContain('/dashboards');
    expect(hrefs('prestador')).not.toContain('/dashboards');
  });

  it('admin de TI vê Configurações mas não Veículos', () => {
    expect(hrefs('admin_ti')).toContain('/configuracoes/whatsapp');
    expect(hrefs('admin_ti')).not.toContain('/veiculos');
  });

  it('só quem tem usuarios:gerir vê Usuários', () => {
    expect(hrefs('admin_ti')).toContain('/usuarios');
    expect(hrefs('gestao_frota')).not.toContain('/usuarios');
    expect(hrefs('diretoria')).not.toContain('/usuarios');
  });

  it('Departamentos só para quem edita cadastros (veiculos:editar)', () => {
    expect(hrefs('gestao_frota')).toContain('/departamentos');
    expect(hrefs('gestor_filial')).not.toContain('/departamentos');
    expect(hrefs('diretoria')).not.toContain('/departamentos');
  });

  it('Empréstimos para gestor de filial, gestão de frota e diretoria (#45)', () => {
    for (const papel of ['gestor_filial', 'gestao_frota', 'diretoria'])
      expect(hrefs(papel)).toContain('/emprestimos');
    expect(hrefs('condutor')).not.toContain('/emprestimos');
    expect(hrefs('admin_ti')).not.toContain('/emprestimos');
  });

  it('Pessoas e senhas só para quem reseta senha (gestor de filial e gestão de frota)', () => {
    expect(hrefs('gestor_filial')).toContain('/pessoas-senhas');
    expect(hrefs('gestao_frota')).toContain('/pessoas-senhas');
    expect(hrefs('admin_ti')).not.toContain('/pessoas-senhas');
  });

  it('Integrações só para quem importa (veiculos:editar ou integracoes:gerir)', () => {
    expect(hrefs('gestao_frota')).toContain('/importacao');
    expect(hrefs('admin_ti')).toContain('/importacao');
    expect(hrefs('diretoria')).not.toContain('/importacao');
    expect(hrefs('gestor_filial')).not.toContain('/importacao');
    expect(hrefs('financeiro')).not.toContain('/importacao');
  });

  it('Cadastro para a gestão de frota e o gestor de filial (pelo papel)', () => {
    expect(hrefs('gestao_frota')).toContain('/cadastro');
    expect(hrefs('gestor_filial')).toContain('/cadastro');
    expect(hrefs('diretoria')).not.toContain('/cadastro');
    expect(hrefs('condutor')).not.toContain('/cadastro');
    expect(hrefs('admin_ti')).not.toContain('/cadastro');
    expect(hrefs('gestao_frota').filter((h) => h === '/cadastro')).toHaveLength(1);
  });

  it('Configurações abre nas regras para quem edita; TI cai direto no WhatsApp', () => {
    expect(hrefConfiguracoes(sessaoSimulada('gestao_frota', {}))).toBe('/configuracoes');
    expect(hrefConfiguracoes(sessaoSimulada('admin_ti', {}))).toBe('/configuracoes/whatsapp');
    expect(hrefConfiguracoes(null)).toBeNull();
  });

  it('diretoria não vê Configurações nem Chamados; sem sessão, nada', () => {
    expect(hrefs('diretoria').some((h) => h.startsWith('/configuracoes'))).toBe(false);
    expect(hrefs('diretoria')).not.toContain('/chamados');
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
    expect(hrefsDa('Configuração')).toEqual(['/importacao', '/configuracoes']);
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
