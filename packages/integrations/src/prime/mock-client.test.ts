import { describe, expect, it } from 'vitest';
import { InMemoryPrimeClient } from './mock-client';
import type { Abastecimento } from './prime.schema';

const agora = new Date('2026-01-10T12:00:00Z');
const abastecimento = (placa: string, iso: string): Abastecimento => ({
  id: `${placa}-${iso}`,
  placa,
  dataHora: new Date(iso),
  litros: 40,
  valorTotal: 250,
  hodometroKm: 1000,
  posto: 'Posto',
  combustivel: 'diesel_s10',
});

describe('InMemoryPrimeClient', () => {
  it('filtra abastecimentos por período e placa', async () => {
    const prime = new InMemoryPrimeClient([
      abastecimento('AAA1A11', '2026-01-02T00:00:00Z'),
      abastecimento('AAA1A11', '2026-02-02T00:00:00Z'),
      abastecimento('BBB2B22', '2026-01-03T00:00:00Z'),
    ]);
    const janeiro = {
      desde: new Date('2026-01-01T00:00:00Z'),
      ate: new Date('2026-01-31T23:59:59Z'),
    };
    expect(await prime.listarAbastecimentos(janeiro)).toHaveLength(2);
    expect(await prime.listarAbastecimentos({ ...janeiro, placa: 'AAA1A11' })).toHaveLength(1);
  });

  it('começa livre, bloqueia e libera', async () => {
    const prime = new InMemoryPrimeClient([], () => agora);
    expect(await prime.consultarBloqueio('AAA1A11')).toEqual({
      placa: 'AAA1A11',
      bloqueado: false,
      motivo: null,
      atualizadoEm: agora,
    });
    await prime.bloquearAbastecimento('AAA1A11', 'teste');
    expect((await prime.consultarBloqueio('AAA1A11')).bloqueado).toBe(true);
    await prime.liberarAbastecimento('AAA1A11');
    expect((await prime.consultarBloqueio('AAA1A11')).bloqueado).toBe(false);
  });

  it('usa o relógio real por padrão', async () => {
    const status = await new InMemoryPrimeClient().consultarBloqueio('AAA1A11');
    expect(status.atualizadoEm).toBeInstanceOf(Date);
  });
});
