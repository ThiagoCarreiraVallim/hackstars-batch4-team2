import { describe, expect, it } from 'vitest';
import { gerarXlsx } from './__fixtures__/xlsx';
import { lerXlsx, valorCelula } from './xlsx';

describe('lerXlsx', () => {
  it('lê abas como matriz, com fórmula, rich text, link e data', async () => {
    const data = new Date(Date.UTC(2026, 10, 28));
    const arquivo = await gerarXlsx([
      {
        nome: 'Uma',
        linhas: [
          ['texto', 12.5, true, data],
          [{ formula: 'B1*2', result: 25 }, { richText: [{ text: 'ri' }, { text: 'co' }] }],
          [{ text: 'link', hyperlink: 'https://exemplo.invalid' }, null, 'fim'],
        ],
      },
      { nome: 'Duas', linhas: [['só']] },
    ]);
    const abas = await lerXlsx(arquivo);
    expect(abas.map((a) => a.nome)).toEqual(['Uma', 'Duas']);
    expect(abas[0]!.linhas).toEqual([
      ['texto', 12.5, true, data],
      [25, 'rico', null, null],
      ['link', null, 'fim', null],
    ]);
    expect(abas[1]!.linhas).toEqual([['só']]);
  });

  it('aceita ArrayBuffer e rejeita arquivo que não é xlsx', async () => {
    const arquivo = await gerarXlsx([{ nome: 'A', linhas: [['x']] }]);
    const buffer = arquivo.buffer.slice(
      arquivo.byteOffset,
      arquivo.byteOffset + arquivo.byteLength,
    );
    expect((await lerXlsx(buffer as ArrayBuffer))[0]!.linhas).toEqual([['x']]);
    await expect(lerXlsx(new TextEncoder().encode('não é planilha'))).rejects.toThrow();
  });
});

describe('valorCelula', () => {
  it('erro e fórmula sem resultado viram null', () => {
    expect(valorCelula({ error: '#N/A' } as never)).toBeNull();
    expect(valorCelula({ formula: 'A1' } as never)).toBeNull();
    expect(valorCelula({ formula: 'A1', result: { error: '#DIV/0!' } } as never)).toBeNull();
    expect(valorCelula({ sharedFormula: 'A1', result: 'ok' } as never)).toBe('ok');
    expect(valorCelula(undefined as never)).toBeNull();
    expect(valorCelula({ outro: 1 } as never)).toBeNull();
  });
});
