import { describe, expect, it } from 'vitest';
import {
  PASSOS_FOTO,
  alternarProblema,
  avaliarFoto,
  etapasPassagem,
  lerProblemas,
  listarChamados,
  obterConclusao,
  obterInicioCampo,
  obterPassagem,
} from './operacao';

describe('chamados (mock)', () => {
  it('ordena abertos pelo SLA mais apertado, fechados no fim, e liga ao veículo', async () => {
    const cs = await listarChamados();
    expect(cs).toHaveLength(5);
    expect(cs[0]!.numero).toBe(319);
    expect(cs.at(-1)!.numero).toBe(305);
    expect(cs.find((c) => c.numero === 312)?.filial).toBe('Sinop');
    expect(cs.find((c) => c.numero === 305)?.placa).toBeNull();
    for (let i = 1; i < cs.length - 1; i++)
      expect(cs[i]!.slaRestante).toBeGreaterThanOrEqual(cs[i - 1]!.slaRestante);
  });

  it('filtra por status', async () => {
    expect((await listarChamados({ status: 'aberto' })).map((c) => c.numero).sort()).toEqual([
      318, 320,
    ]);
  });
});

describe('campo (mock)', () => {
  it('início na véspera e no dia do bloqueio', async () => {
    const v = await obterInicioCampo('vespera');
    expect(v.bloqueado).toBe(false);
    expect(v.cartao.tom).toBe('atencao');
    const b = await obterInicioCampo('bloqueio');
    expect(b.bloqueado).toBe(true);
    expect(b.cartao.tom).toBe('critico');
    expect(b.avisos.length).toBe(v.avisos.length + 1);
    expect(await obterInicioCampo()).toEqual(v);
  });

  it('5 fotos obrigatórias (4 externas + painel) e avaliação de qualidade', () => {
    expect(PASSOS_FOTO.map((f) => f.posicao)).toEqual([
      'frente',
      'lateral_direita',
      'lateral_esquerda',
      'traseira',
      'painel_hodometro',
    ]);
    expect(avaliarFoto('boa').medidores.every((m) => m.ok)).toBe(true);
    expect(avaliarFoto('tremida').medidores[0]!.ok).toBe(false);
    expect(avaliarFoto('escura').medidores[1]!.ok).toBe(false);
    expect(avaliarFoto('repetida').tom).toBe('critico');
  });

  it('conclusão e passagem', async () => {
    const c = await obterConclusao();
    expect(Math.abs(c.km.foto - c.km.digitado)).toBeLessThanOrEqual(c.km.tolerancia);
    expect(c.itens.map((i) => i.id)).toEqual(
      expect.arrayContaining(['pneus', 'para_brisa', 'limpador']),
    );
    expect(c.liberacao.every((l) => l.hora === c.liberacao[0]!.hora)).toBe(true);
    const p = await obterPassagem();
    expect(p.comQuem.cnh).toMatch(/^\*+\d{4}$/);
    for (const k of p.candidatos) expect(k.cnh).toMatch(/^\*{7}\d{4}$/);
    expect(p.candidatos.filter((k) => !k.podeReceber)).toHaveLength(1);
    expect(etapasPassagem('passar').map((e) => e.id)).toEqual(['quem', 'fotos', 'assinaturas']);
    expect(etapasPassagem('peguei').map((e) => e.id)).toEqual(['fotos', 'assinaturas']);
  });

  it('itens: só os com problema vão na URL', () => {
    expect(lerProblemas('pneus,x,pneus,limpador')).toEqual(['pneus', 'limpador']);
    expect(lerProblemas(undefined)).toEqual([]);
    expect(alternarProblema(['pneus'], 'pneus')).toBe('');
    expect(alternarProblema(['pneus'], 'oleo')).toBe('pneus,oleo');
  });
});
