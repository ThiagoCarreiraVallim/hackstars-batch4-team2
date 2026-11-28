import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importarTelemetriaCsv, parseDataHora, parseNumero } from './telemetria';

const fixture = (nome: string) =>
  readFileSync(new URL(`./__fixtures__/${nome}`, import.meta.url), 'utf8');

describe('parsers', () => {
  it('lê números pt-BR e en', () => {
    expect(parseNumero('45.398,5', 'pt-BR')).toBe(45398.5);
    expect(parseNumero('80,420.9', 'en')).toBe(80420.9);
    expect(parseNumero('abc', 'en')).toBeNull();
    expect(parseNumero(' ', 'pt-BR')).toBeNull();
  });

  it('lê datas dd/mm/aaaa no fuso de MT e ISO', () => {
    expect(parseDataHora('01/03/2026 07:10')?.toISOString()).toBe('2026-03-01T11:10:00.000Z');
    expect(parseDataHora('01/03/2026')?.toISOString()).toBe('2026-03-01T04:00:00.000Z');
    expect(parseDataHora('2026-03-01T07:00:00Z')?.toISOString()).toBe('2026-03-01T07:00:00.000Z');
    expect(parseDataHora('ontem')).toBeNull();
    expect(parseDataHora('2026-13-45')).toBeNull();
    expect(parseDataHora(undefined)).toBeNull();
  });
});

describe('importarTelemetriaCsv', () => {
  it('Mobi7: normaliza linhas válidas e aponta as inválidas com número da linha', () => {
    const r = importarTelemetriaCsv(fixture('mobi7.csv'), 'mobi7');
    expect(r.totalLinhas).toBe(4);
    expect(r.validos).toHaveLength(2);
    expect(r.validos[0]).toMatchObject({
      fornecedor: 'mobi7',
      linha: 2,
      placa: 'ABC1D23',
      condutor: 'João da Silva',
      kmInicial: 45210,
      kmFinal: 45398.5,
      kmPercorrido: 188.5,
    });
    expect(r.validos[1]).toMatchObject({ placa: 'QWE4R56', kmPercorrido: 310.2 });
    expect(r.erros).toEqual([
      { linha: 4, mensagens: ['placa inválida'] },
      {
        linha: 5,
        mensagens: ['data final anterior à inicial', 'odômetro final menor que o inicial'],
      },
    ]);
  });

  it('SigaSul: outro layout, mesma saída; ignora linha em branco', () => {
    const r = importarTelemetriaCsv(fixture('sigasul.csv'), 'sigasul');
    expect(r.totalLinhas).toBe(3);
    expect(r.validos.map((v) => [v.placa, v.condutor, v.kmPercorrido])).toEqual([
      ['BRA2E19', 'Carlos Lima', 210.5],
      ['MTZ3F45', null, 80],
    ]);
    expect(r.erros).toEqual([
      { linha: 5, mensagens: ['data inicial inválida', 'odômetro inicial inválido'] },
    ]);
  });

  it('recusa arquivo sem as colunas do fornecedor', () => {
    const r = importarTelemetriaCsv(fixture('sigasul.csv'), 'mobi7');
    expect(r.validos).toEqual([]);
    expect(r.erros[0]?.linha).toBe(1);
    expect(r.erros[0]?.mensagens).toContain('coluna obrigatória ausente: "Placa"');
  });

  it('remove BOM do Excel', () => {
    const r = importarTelemetriaCsv(`\uFEFF${fixture('mobi7.csv')}`, 'mobi7');
    expect(r.validos).toHaveLength(2);
  });
});
