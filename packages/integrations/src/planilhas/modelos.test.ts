import { describe, expect, it } from 'vitest';
import { criarAnonimizador } from '../prime-export/anonimizar';
import { importarBasePessoas } from './base-pessoas';
import { importarCustoOperacional } from './custo-operacional';
import { COLUNAS_ESPERADAS, gerarModeloPlanilha, type FonteModelo } from './modelos';
import { importarRelacaoVeiculos } from './relacao-veiculos';
import { importarUnidades, lerCsvUnidades } from './unidades';
import { lerXlsx } from './xlsx';

const anonimizador = criarAnonimizador('chave-de-teste-com-32-caracteres-ok!');

describe('gerarModeloPlanilha', () => {
  it('relação de veículos: lida de volta, 0 erros e 0 avisos', async () => {
    const m = await gerarModeloPlanilha('planilha_frota');
    expect(m.nomeArquivo).toBe('modelo-relacao-veiculos.xlsx');
    expect(m.tipo).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    const r = importarRelacaoVeiculos(await lerXlsx(m.conteudo));
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.validos.length).toBeGreaterThan(0);
  });

  it('custo operacional: previsto e realizado, com manutenção da frota', async () => {
    const m = await gerarModeloPlanilha('planilha_orcamento');
    expect(m.nomeArquivo).toBe('modelo-custo-operacional.xlsx');
    const r = importarCustoOperacional(await lerXlsx(m.conteudo), { ano: 2026 });
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.validos.some((v) => v.categoria === 'manutencao_frota')).toBe(true);
    expect(r.validos.every((v) => v.previsto !== null && v.realizado !== null)).toBe(true);
  });

  it('base de pessoas: lida de volta, 0 erros', async () => {
    const m = await gerarModeloPlanilha('planilha_pessoas');
    expect(m.nomeArquivo).toBe('modelo-base-pessoas.xlsx');
    const r = importarBasePessoas(await lerXlsx(m.conteudo), { anonimizador, empresa: 'amazonia' });
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.validos).toHaveLength(2);
  });

  it('mapa de unidades: CSV UTF-8 com BOM, 0 erros', async () => {
    const m = await gerarModeloPlanilha('planilha_unidades');
    expect(m.nomeArquivo).toBe('modelo-mapa-unidades.csv');
    expect(m.tipo).toBe('text/csv; charset=utf-8');
    expect([...m.conteudo.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const r = importarUnidades(lerCsvUnidades(m.conteudo));
    expect(r.erros).toEqual([]);
    expect(r.avisos).toEqual([]);
    expect(r.validos.map((v) => v.codigo)).toEqual(['X01', 'X02']);
  });

  it('colunas esperadas para as 4 fontes', () => {
    const fontes: FonteModelo[] = [
      'planilha_frota',
      'planilha_orcamento',
      'planilha_pessoas',
      'planilha_unidades',
    ];
    expect(Object.keys(COLUNAS_ESPERADAS).sort()).toEqual([...fontes].sort());
    expect(COLUNAS_ESPERADAS.planilha_pessoas.obrigatorias).toEqual(['NOME', 'UNIDADE']);
    expect(COLUNAS_ESPERADAS.planilha_unidades.obrigatorias).toEqual(['unidade', 'cidade', 'uf']);
  });
});
