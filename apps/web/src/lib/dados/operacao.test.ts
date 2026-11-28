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
  obterResumoChamados,
} from './operacao';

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
