import { beforeEach, describe, expect, it, vi } from 'vitest';

const migrate = vi.fn();
const aplicarSeedSimulado = vi.fn();
const end = vi.fn();

vi.mock('drizzle-orm/postgres-js/migrator', () => ({ migrate }));
vi.mock('./seed-aplicar', () => ({ aplicarSeedSimulado }));
vi.mock('./client', () => ({ createDb: vi.fn(() => ({ db: { falso: true }, sql: { end } })) }));

const { flagLigada, migrarBanco } = await import('./migrar');

describe('migrarBanco', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    migrate.mockResolvedValue(undefined);
    aplicarSeedSimulado.mockResolvedValue('Seed simulado OK');
  });

  it('aplica as migrações da pasta e fecha a conexão, sem seed por padrão', async () => {
    const log = vi.fn();
    await migrarBanco({ url: 'postgres://x', pastaMigracoes: '/app/drizzle', log });
    expect(migrate).toHaveBeenCalledWith({ falso: true }, { migrationsFolder: '/app/drizzle' });
    expect(aplicarSeedSimulado).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledOnce();
    expect(log).toHaveBeenCalledWith('migrar: banco em dia');
  });

  it('grava o seed depois das migrações quando pedido', async () => {
    const log = vi.fn();
    await migrarBanco({ url: 'postgres://x', pastaMigracoes: '/m', seed: true, log });
    expect(aplicarSeedSimulado).toHaveBeenCalledOnce();
    expect(log).toHaveBeenLastCalledWith('migrar: Seed simulado OK');
  });

  it('falha de migração propaga, não grava seed e fecha a conexão', async () => {
    migrate.mockRejectedValue(new Error('sintaxe'));
    await expect(
      migrarBanco({ url: 'postgres://x', pastaMigracoes: '/m', seed: true, log: vi.fn() }),
    ).rejects.toThrow('sintaxe');
    expect(aplicarSeedSimulado).not.toHaveBeenCalled();
    expect(end).toHaveBeenCalledOnce();
  });
});

describe('flagLigada', () => {
  it.each([
    ['1', true],
    ['true', true],
    [' SIM ', true],
    ['0', false],
    ['', false],
    [undefined, false],
  ])('%s -> %s', (valor, esperado) => {
    expect(flagLigada(valor)).toBe(esperado);
  });
});
