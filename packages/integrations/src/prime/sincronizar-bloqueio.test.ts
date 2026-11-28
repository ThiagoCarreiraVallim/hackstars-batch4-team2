import { describe, expect, it } from 'vitest';
import { InMemoryPrimeClient } from './mock-client';
import { sincronizarBloqueioPorChecklist } from './sincronizar-bloqueio';

const placa = 'ABC1D23';
const agora = new Date('2026-01-10T12:00:00Z');
const vencido = new Date('2026-01-01T12:00:00Z');
const emDia = new Date('2026-01-09T12:00:00Z');

describe('F04 · sincronizarBloqueioPorChecklist', () => {
  it('bloqueia no Prime quando o checklist venceu e libera quando é feito', async () => {
    const prime = new InMemoryPrimeClient([], () => agora);

    const bloqueio = await sincronizarBloqueioPorChecklist({
      prime,
      placa,
      ultimoChecklistEm: vencido,
      agora,
    });
    expect(bloqueio.acao).toBe('bloquear');
    expect(await prime.consultarBloqueio(placa)).toMatchObject({
      bloqueado: true,
      motivo: expect.stringMatching(/^\[checklist\]/),
    });

    const liberacao = await sincronizarBloqueioPorChecklist({
      prime,
      placa,
      ultimoChecklistEm: emDia,
      agora,
    });
    expect(liberacao.acao).toBe('liberar');
    expect((await prime.consultarBloqueio(placa)).bloqueado).toBe(false);
  });

  it('não libera bloqueio manual', async () => {
    const prime = new InMemoryPrimeClient([], () => agora);
    await prime.bloquearAbastecimento(placa, 'Bloqueio manual: sinistro');

    const decisao = await sincronizarBloqueioPorChecklist({
      prime,
      placa,
      ultimoChecklistEm: emDia,
      agora,
    });
    expect(decisao.acao).toBe('nenhuma');
    expect((await prime.consultarBloqueio(placa)).bloqueado).toBe(true);
  });

  it('não chama o Prime à toa quando está tudo em dia', async () => {
    const prime = new InMemoryPrimeClient([], () => agora);
    const decisao = await sincronizarBloqueioPorChecklist({
      prime,
      placa,
      ultimoChecklistEm: emDia,
      agora,
    });
    expect(decisao.acao).toBe('nenhuma');
  });
});
