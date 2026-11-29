import { describe, expect, it } from 'vitest';
import { configTeste } from './__fixtures__/dados';
import { CAMINHO_VISAO, codificarVisao, decodificarVisao, hrefVisao } from './url';

describe('?v= da visão personalizada', () => {
  it('ida e volta com acento e filtros, em base64url sem padding', () => {
    const c = configTeste({
      linhas: 'cidade',
      colunas: 'combustivel',
      grafico: 'pizza',
      filtros: { cidade: ['Cuiabá', 'Goiânia'], combustivel: [] },
    });
    const v = codificarVisao(c);
    expect(v).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodificarVisao(v)).toEqual(c);
    expect(hrefVisao(c)).toBe(`${CAMINHO_VISAO}?v=${v}`);
  });

  it('formato documentado: base64url do JSON da config', () => {
    const c = configTeste();
    const json = Buffer.from(codificarVisao(c), 'base64url').toString('utf8');
    expect(JSON.parse(json)).toEqual(c);
  });

  it('normaliza o que vem da URL (ex.: litros força combustível)', () => {
    const c = { ...configTeste(), indicador: 'litros' as const, filtros: {} };
    const v = Buffer.from(JSON.stringify(c)).toString('base64url');
    expect(decodificarVisao(v)?.filtros).toEqual({ categoria: ['combustivel'] });
  });

  it('ausente, malformado ou fora do schema → null', () => {
    expect(decodificarVisao(undefined)).toBeNull();
    expect(decodificarVisao('')).toBeNull();
    expect(decodificarVisao('não base64!')).toBeNull();
    expect(decodificarVisao(Buffer.from('{').toString('base64url'))).toBeNull();
    expect(decodificarVisao(Buffer.from('{"versao":2}').toString('base64url'))).toBeNull();
    expect(decodificarVisao(Buffer.from([0xff, 0xfe]).toString('base64url'))).toBeNull();
    expect(decodificarVisao('a'.repeat(9000))).toBeNull();
  });
});
