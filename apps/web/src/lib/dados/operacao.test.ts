import { describe, expect, it } from 'vitest';
import { listarChamados, obterResumoChamados } from './operacao';

describe('chamados (mock)', () => {
  it('abertos primeiro pelo SLA mais apertado, resolvidos no fim; liga ao veículo', async () => {
    const cs = await listarChamados();
    expect(cs).toHaveLength(9);
    expect(cs[0]!.numero).toBe(312); // SLA estourado vem primeiro
    expect(cs.slice(-2).every((c) => c.coluna === 'resolvido')).toBe(true);
    expect(cs.find((c) => c.numero === 312)).toMatchObject({
      filial: 'Sinop',
      coluna: 'andamento',
    });
    expect(cs.find((c) => c.numero === 305)?.coluna).toBe('terceiro');
    const abertos = cs.filter((c) => c.coluna !== 'resolvido');
    for (let i = 1; i < abertos.length; i++)
      expect(abertos[i]!.slaRestante).toBeGreaterThanOrEqual(abertos[i - 1]!.slaRestante);
  });

  it('filtra por status e por grupo de categoria', async () => {
    expect((await listarChamados({ status: 'aberto' })).map((c) => c.numero).sort()).toEqual([
      316, 317, 318,
    ]);
    expect((await listarChamados({ grupo: 'Pneus' })).map((c) => c.numero).sort()).toEqual([
      301, 318,
    ]);
  });

  it('resumo do topo do quadro', async () => {
    const r = await obterResumoChamados();
    expect(r.abertos).toBe(7);
    expect(r.causaMaisComum).toBe('Manutenção');
  });
});
