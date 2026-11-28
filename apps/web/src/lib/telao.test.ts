import { describe, expect, it } from 'vitest';
import { obterTelao } from './dados';
import { lerEtapa, telaoNaEtapa } from './telao';

describe('telão por etapa', () => {
  it('lê a etapa da URL dentro dos limites', () => {
    expect(lerEtapa(undefined, 4)).toBe(0);
    expect(lerEtapa('2', 4)).toBe(2);
    expect(lerEtapa('9', 4)).toBe(4);
    expect(lerEtapa('-1', 4)).toBe(0);
    expect(lerEtapa('1.5', 4)).toBe(0);
  });

  it('início: bloqueado, 1º passo "agora", cronômetro zerado e 1 linha no log', async () => {
    const e = telaoNaEtapa(await obterTelao(), 0);
    expect(e.status.rotulo).toBe('BLOQUEADO');
    expect(e.status.nota).toContain('vencido');
    expect(e.passos.map((p) => p.estado)).toEqual([
      'agora',
      'aguardando',
      'aguardando',
      'aguardando',
    ]);
    expect(e.kpis[2]).toMatchObject({ rotulo: 'Tempo do jurado', valor: '0:00' });
    expect(e.log).toHaveLength(1);
  });

  it('no meio: passos feitos com subtexto, log mais recente primeiro', async () => {
    const t = await obterTelao();
    const e = telaoNaEtapa(t, 2);
    expect(e.passos.map((p) => p.estado)).toEqual(['feito', 'feito', 'agora', 'aguardando']);
    expect(e.passos[0]).toMatchObject({ marca: '✓', sub: t.etapas[0]!.feito });
    expect(e.passos[3]!.sub).toBe('aguardando');
    expect(e.status.nota).toBe(t.notas.andamento);
    expect(e.log[0]!.hora).toBe(t.log[2]!.hora);
    expect(e.kpis[2]!.valor).toBe('...');
  });

  it('fim: liberado, indicadores do depois e tempo do jurado', async () => {
    const t = await obterTelao();
    const e = telaoNaEtapa(t, t.etapas.length);
    expect(e.liberado).toBe(true);
    expect(e.status.rotulo).toBe('LIBERADO');
    expect(e.passos.every((p) => p.estado === 'feito')).toBe(true);
    expect(e.kpis.map((k) => k.valor)).toEqual(['85%', '2', t.tempoJurado]);
    expect(e.log).toHaveLength(t.log.length);
  });
});
