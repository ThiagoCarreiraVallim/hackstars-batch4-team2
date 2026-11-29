import { describe, expect, it } from 'vitest';
import {
  CAMPO_OBRIGATORIO_ARTEFATO,
  KINDS_ARTEFATO,
  artefatoSchema,
  centavos,
  centavosOuNull,
  valorNaUnidade,
  type Artefato,
} from './artefatos';

const exemplos: Artefato[] = [
  {
    kind: 'metric',
    title: 'Gasto com diesel',
    value: 1_234_567,
    unit: 'centavos',
    change: { value: -4.2, unit: 'percentual', label: 'contra o mês anterior' },
    compare: [{ label: 'Meta', value: 1_000_000, unit: 'centavos' }],
    period: { from: '2026-10', to: '2026-10' },
  },
  {
    kind: 'bars',
    title: 'Gasto por filial',
    unit: 'centavos',
    series: ['combustivel', 'manutencao'],
    bars: [{ label: 'Sinop', value: 120_000, series: 'combustivel', id: 'f1' }],
  },
  {
    kind: 'series',
    title: 'Mês a mês',
    unit: 'litros',
    points: [
      { x: '2026-09', value: 10.5 },
      { x: '2026-10', value: null },
    ],
  },
  {
    kind: 'report',
    title: 'Abastecimentos',
    columns: [
      { key: 'placa', label: 'Placa' },
      { key: 'valor', label: 'Valor', unit: 'centavos' },
    ],
    rows: [{ placa: 'ABC1D23', valor: 25_000 }],
    totals: { placa: 'Total', valor: 25_000 },
    total: 1,
  },
  {
    kind: 'comparison',
    title: 'Pago x rede',
    unit: 'centavos_por_litro',
    items: [
      { label: 'Pago', value: 619 },
      { label: 'Menor da rede', value: 589, detail: 'Posto X' },
    ],
  },
  {
    kind: 'list',
    title: 'Veículos bloqueados',
    items: [
      {
        id: 'v1',
        title: 'ABC1D23',
        subtitle: 'Hilux',
        status: 'bloqueado',
        tone: 'critico',
        fields: [{ label: 'Gasto no mês', value: 10_000, unit: 'centavos' }],
      },
    ],
    total: 1,
  },
  {
    kind: 'timeline',
    title: 'Histórico',
    events: [{ at: '2026-10-01T12:00:00.000Z', type: 'checklist', text: 'Checklist aprovado' }],
  },
  {
    kind: 'file',
    title: 'Relatório',
    url: 'https://exemplo.local/r.xlsx',
    name: 'r.xlsx',
    mimetype: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    size: 1024,
  },
];

describe('artefatoSchema', () => {
  it('aceita um exemplo de cada formato e cobre a lista fechada', () => {
    for (const a of exemplos) expect(artefatoSchema.parse(a)).toEqual(a);
    expect(new Set(exemplos.map((a) => a.kind))).toEqual(new Set(KINDS_ARTEFATO));
  });

  it('cada formato exige o próprio campo obrigatório', () => {
    for (const a of exemplos) {
      const campo = CAMPO_OBRIGATORIO_ARTEFATO[a.kind];
      const { [campo]: _fora, ...sem } = a as Record<string, unknown>;
      expect(artefatoSchema.safeParse(sem).success, `${a.kind} sem ${campo}`).toBe(false);
    }
    const report = exemplos.find((a) => a.kind === 'report')!;
    const { rows: _rows, ...semRows } = report as Record<string, unknown>;
    expect(artefatoSchema.safeParse(semRows).success).toBe(false);
  });

  it('recusa kind fora da lista', () => {
    expect(artefatoSchema.safeParse({ kind: 'table', title: 'x', columns: [] }).success).toBe(
      false,
    );
  });

  it('dinheiro só em centavos inteiros, em qualquer formato', () => {
    const quebrados: unknown[] = [
      { kind: 'metric', title: 'x', value: 10.5, unit: 'centavos' },
      {
        kind: 'metric',
        title: 'x',
        value: 1,
        unit: 'quantidade',
        change: { value: 0.5, unit: 'centavos', label: 'x' },
      },
      {
        kind: 'metric',
        title: 'x',
        value: 1,
        unit: 'quantidade',
        compare: [{ label: 'x', value: 1.1, unit: 'centavos' }],
      },
      { kind: 'bars', title: 'x', unit: 'centavos', bars: [{ label: 'a', value: 1.5 }] },
      { kind: 'series', title: 'x', unit: 'centavos', points: [{ x: '2026-01', value: 0.1 }] },
      {
        kind: 'report',
        title: 'x',
        columns: [{ key: 'v', label: 'V', unit: 'centavos' }],
        rows: [{ v: 1.25 }],
      },
      {
        kind: 'comparison',
        title: 'x',
        unit: 'centavos_por_litro',
        items: [{ label: 'a', value: 6.19 }],
      },
      {
        kind: 'list',
        title: 'x',
        items: [{ title: 'a', fields: [{ label: 'v', value: 1.5, unit: 'centavos' }] }],
      },
    ];
    for (const q of quebrados) expect(artefatoSchema.safeParse(q).success).toBe(false);
  });

  it('série exige x em AAAA-MM ou AAAA-MM-DD; timeline exige instante ISO', () => {
    expect(
      artefatoSchema.safeParse({
        kind: 'series',
        title: 'x',
        unit: 'litros',
        points: [{ x: 'outubro', value: 1 }],
      }).success,
    ).toBe(false);
    expect(
      artefatoSchema.safeParse({
        kind: 'timeline',
        title: 'x',
        events: [{ at: 'ontem', type: 'a', text: 'b' }],
      }).success,
    ).toBe(false);
  });
});

describe('centavos', () => {
  it('arredonda reais para centavos inteiros', () => {
    expect(centavos(12.345)).toBe(1235);
    expect(centavos(0.1 + 0.2)).toBe(30);
    expect(centavosOuNull(null)).toBeNull();
    expect(centavosOuNull(undefined)).toBeNull();
    expect(centavosOuNull(Number.NaN)).toBeNull();
    expect(centavosOuNull(1.5)).toBe(150);
  });

  it('valorNaUnidade só cobra inteiro de moeda', () => {
    expect(valorNaUnidade(1.5, 'litros')).toBe(true);
    expect(valorNaUnidade(1.5, undefined)).toBe(true);
    expect(valorNaUnidade('x', 'centavos')).toBe(true);
    expect(valorNaUnidade(1.5, 'centavos')).toBe(false);
  });
});
