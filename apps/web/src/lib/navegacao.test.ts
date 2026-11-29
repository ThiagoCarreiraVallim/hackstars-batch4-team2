import { describe, expect, it } from 'vitest';
import { MENU_CAMPO, hrefConfiguracoes, inicioPorSessao, itemAtivo, menuGestao } from './navegacao';
import { sessaoSimulada } from './sessao';

const hrefs = (papel: string) => menuGestao(sessaoSimulada(papel, {})).map((i) => i.href);

describe('menuGestao', () => {
  it('gestão de frota vê tudo, inclusive Configurações (regras e cadastros)', () => {
    expect(hrefs('gestao_frota')).toContain('/configuracoes');
    expect(hrefs('gestao_frota')).toContain('/fechamento');
    expect(hrefs('gestao_frota')).toContain('/precos-rede');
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
  it('menu do campo tem 4 itens', () => {
    expect(MENU_CAMPO).toHaveLength(4);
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
