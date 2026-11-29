import { describe, expect, it } from 'vitest';
import { LimiteChamadas } from './limite';

describe('LimiteChamadas', () => {
  it('aceita até o máximo na janela e libera quando a janela anda', () => {
    const l = new LimiteChamadas(3, 60_000);
    const t0 = 1_000_000;
    expect([0, 1, 2].map((i) => l.consumir('a', t0 + i))).toEqual([true, true, true]);
    expect(l.consumir('a', t0 + 10)).toBe(false);
    // outra pessoa tem a própria conta
    expect(l.consumir('b', t0 + 10)).toBe(true);
    // a recusada não conta: um minuto depois da primeira, abre uma vaga
    expect(l.consumir('a', t0 + 60_000)).toBe(true);
    expect(l.consumir('a', t0 + 60_000)).toBe(false);
  });

  it('padrão de 60 por minuto', () => {
    const l = new LimiteChamadas();
    expect(l.maximo).toBe(60);
    expect(l.janelaMs).toBe(60_000);
    for (let i = 0; i < 60; i++) expect(l.consumir('u', 5_000 + i)).toBe(true);
    expect(l.consumir('u', 5_100)).toBe(false);
  });

  it('esquece quem parou de chamar quando o mapa cresce', () => {
    const l = new LimiteChamadas(1, 1000);
    for (let i = 0; i < 1001; i++) l.consumir(`u${i}`, 0);
    // tudo vencido: a próxima chamada limpa e o mapa encolhe
    l.consumir('novo', 5000);
    const mapa = (l as unknown as { chamadas: Map<string, number[]> }).chamadas;
    expect(mapa.size).toBe(1);
  });
});
