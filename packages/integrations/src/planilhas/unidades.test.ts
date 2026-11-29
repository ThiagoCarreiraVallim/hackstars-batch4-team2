import { describe, expect, it } from 'vitest';
import { gerarXlsx } from './__fixtures__/xlsx';
import { UFS, importarUnidades, lerCsvUnidades } from './unidades';
import { lerXlsx } from './xlsx';

/** Unidades e cidades inventadas (SIMULADO). */
const CSV = [
  'Unidade;CIDADE;UF;Observação',
  'X01 - SERVIÇOS;Cidade Simulada;mt;oi',
  ';;;',
  'X02 PEÇAS;Outra Cidade;XX;',
  'AMAZ09 - SERVICOS;Qualquer;MT;',
  'x01-oficina;Cidade Repetida;MT;',
  ';;MT;',
  `${'U'.repeat(61)};${'C'.repeat(81)};;`,
  '"X05 - PRAÇA";"Cidade ""Citada""; Norte";PA;',
  '',
].join('\r\n');

describe('lerCsvUnidades', () => {
  it('separa por ";", tira o BOM e aceita string ou bytes', () => {
    const bytes = new TextEncoder().encode(`\uFEFFunidade;cidade;uf\nX01;Cidade;MT\n`);
    const abas = lerCsvUnidades(bytes);
    expect(abas).toEqual([
      {
        nome: 'csv',
        linhas: [
          ['unidade', 'cidade', 'uf'],
          ['X01', 'Cidade', 'MT'],
        ],
      },
    ]);
    expect(lerCsvUnidades('\uFEFFa;;b')).toEqual([{ nome: 'csv', linhas: [['a', null, 'b']] }]);
    expect(lerCsvUnidades('')).toEqual([{ nome: 'csv', linhas: [] }]);
  });
});

describe('importarUnidades', () => {
  it('valida unidade, cidade e UF; extra = aviso; AMAZ07..11 = aviso; repetida = erro', () => {
    const r = importarUnidades(lerCsvUnidades(CSV));
    expect(r.totalLinhas).toBe(7);
    expect(r.validos).toEqual([
      {
        aba: 'csv',
        linha: 2,
        unidade: 'X01 - SERVIÇOS',
        codigo: 'X01',
        cidade: 'Cidade Simulada',
        uf: 'MT',
      },
      {
        aba: 'csv',
        linha: 9,
        unidade: 'X05 - PRAÇA',
        codigo: 'X05',
        cidade: 'Cidade "Citada"; Norte',
        uf: 'PA',
      },
    ]);
    expect(r.erros.map((e) => [e.linha, e.mensagens])).toEqual([
      [4, ['UF inválida: "XX"']],
      [6, ['unidade repetida (já em csv, linha 2)']],
      [7, ['unidade vazia', 'cidade vazia']],
      [8, ['unidade com mais de 60 caracteres', 'cidade com mais de 80 caracteres', 'UF vazia']],
    ]);
    expect(r.avisos).toEqual([
      'coluna ignorada: "Observação" (aba csv)',
      'linha 5 (aba csv): unidade inexistente: AMAZ09; linha ignorada',
    ]);
  });

  it('funciona com a 1ª aba de um .xlsx', async () => {
    const abas = await lerXlsx(
      await gerarXlsx([
        {
          nome: 'Mapa',
          linhas: [
            ['MAPA (SIMULADO)'],
            ['UNIDADE', 'Cidade', 'Uf'],
            ['X07 - PEÇAS', 'Vila Teste', 'GO'],
          ],
        },
        { nome: 'Outra', linhas: [['nada']] },
      ]),
    );
    const r = importarUnidades(abas);
    expect(r.erros).toEqual([]);
    expect(r.validos).toMatchObject([{ aba: 'Mapa', linha: 3, codigo: 'X07', uf: 'GO' }]);
  });

  it('cabeçalho ausente ou incompleto = erro sem nenhuma linha', () => {
    expect(importarUnidades([]).erros).toEqual([
      { aba: '', linha: 1, mensagens: ['arquivo sem linhas'] },
    ]);
    expect(importarUnidades(lerCsvUnidades('x;y\nX01;MT')).erros).toEqual([
      {
        aba: 'csv',
        linha: 1,
        mensagens: [
          'coluna obrigatória ausente: "unidade"',
          'coluna obrigatória ausente: "cidade"',
          'coluna obrigatória ausente: "uf"',
        ],
      },
    ]);
    const r = importarUnidades(lerCsvUnidades('titulo\nunidade;uf\nX01;MT'));
    expect(r.validos).toEqual([]);
    expect(r.erros).toEqual([
      { aba: 'csv', linha: 2, mensagens: ['coluna obrigatória ausente: "cidade"'] },
    ]);
  });

  it('as 27 UFs', () => {
    expect(UFS).toHaveLength(27);
    expect(new Set(UFS).size).toBe(27);
    expect(UFS).toContain('MT');
  });
});
