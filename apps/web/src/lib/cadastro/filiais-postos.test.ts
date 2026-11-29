import { describe, expect, it } from 'vitest';
import { sessaoSimulada } from '../sessao';
import {
  cidadeAConfirmar,
  formatarDistancia,
  formatarPrecoLitro,
  lerFormFilial,
  lerFormPosto,
  nomeEmpresa,
  podeCorrigirFiliaisPostos,
  precoParaCampo,
  precoProvisorio,
  precosAtuais,
} from './filiais-postos';

describe('podeCorrigirFiliaisPostos', () => {
  it('abas abertas só para a gestão de frota', () => {
    expect(podeCorrigirFiliaisPostos(sessaoSimulada('gestao_frota', {}))).toBe(true);
    for (const papel of ['condutor', 'gestor_filial', 'diretoria', 'financeiro', 'admin_ti'])
      expect(podeCorrigirFiliaisPostos(sessaoSimulada(papel, {}))).toBe(false);
    expect(podeCorrigirFiliaisPostos(null)).toBe(false);
  });
});

describe('lerFormFilial', () => {
  it('empresa, nome e cidade obrigatórios ("Não informada" não vale)', () => {
    expect(lerFormFilial({ empresa_id: '', nome: ' ', cidade: 'Não informada' })).toEqual({
      ok: false,
      erros: {
        empresa_id: 'Escolha a empresa.',
        nome: 'Informe o nome da filial.',
        cidade: 'Informe a cidade.',
      },
    });
    expect(lerFormFilial({ empresa_id: 'e1', nome: ' SNP01 ', cidade: 'Sinop ' })).toEqual({
      ok: true,
      corpo: { empresa_id: 'e1', nome: 'SNP01', cidade: 'Sinop' },
    });
    const longo = 'x'.repeat(101);
    expect(lerFormFilial({ empresa_id: 'e1', nome: longo, cidade: longo })).toMatchObject({
      ok: false,
      erros: { nome: 'Use até 100 caracteres.', cidade: 'Use até 100 caracteres.' },
    });
  });
});

describe('lerFormPosto', () => {
  const base = { nome: 'Posto Trevo', endereco: '', distancia_km: '', selo: '' };

  it('preço com vírgula; só manda o que mudou', () => {
    const r = lerFormPosto(
      {
        ...base,
        distancia_km: '3,5',
        selo: 'melhor_escolha',
        preco_gasolina: '6,39',
        preco_diesel: '5,99',
        preco_etanol: '',
      },
      { gasolina: 6.39, diesel: 6.2 },
    );
    expect(r).toEqual({
      ok: true,
      corpo: {
        nome: 'Posto Trevo',
        endereco: null,
        distancia_km: 3.5,
        selo: 'melhor_escolha',
        precos: { diesel: 5.99 },
      },
    });
  });

  it('preço inválido mostra "Preço do diesel inválido."', () => {
    const r = lerFormPosto({ ...base, preco_diesel: '25,00', preco_gasolina: 'abc' }, {});
    expect(r).toEqual({
      ok: false,
      erros: {
        preco_diesel: 'Preço do diesel inválido.',
        preco_gasolina: 'Preço da gasolina inválido.',
      },
    });
  });

  it('nome, distância e selo validados', () => {
    expect(
      lerFormPosto({ nome: '', endereco: 'x'.repeat(201), distancia_km: '-1', selo: 'otimo' }, {}),
    ).toEqual({
      ok: false,
      erros: {
        nome: 'Informe o nome do posto.',
        endereco: 'Use até 200 caracteres.',
        distancia_km: 'Distância inválida.',
        selo: 'Selo inválido.',
      },
    });
    expect(lerFormPosto({ nome: 'x'.repeat(121) }, {})).toMatchObject({
      ok: false,
      erros: { nome: 'Use até 120 caracteres.' },
    });
  });
});

describe('textos da tabela', () => {
  it('preço em R$ com vírgula, distância e pílulas', () => {
    expect(formatarPrecoLitro(6.39)).toBe('R$ 6,39');
    expect(formatarPrecoLitro(6.199)).toBe('R$ 6,199');
    expect(precoParaCampo(6.39)).toBe('6,39');
    expect(precoParaCampo(undefined)).toBe('');
    expect(formatarDistancia(3.5)).toBe('3,5 km');
    expect(formatarDistancia(null)).toBe('—');
    expect(precoProvisorio({ origem: 'rpa' })).toBe(true);
    expect(precoProvisorio({ origem: 'manual' })).toBe(false);
    expect(cidadeAConfirmar('Não informada')).toBe(true);
  });

  it('preços atuais e nome da empresa', () => {
    const t = new Date();
    expect(
      precosAtuais([{ produto: 'etanol', preco: 4.5, atualizadoEm: t, origem: 'rpa' }]),
    ).toEqual({ etanol: 4.5 });
    const empresas = [{ id: 'e1', nome: 'Amazônia Máquinas' }];
    expect(nomeEmpresa({ empresaId: 'e1' }, empresas)).toBe('Amazônia Máquinas');
    expect(nomeEmpresa({ empresaId: null }, empresas)).toBe('—');
  });
});
