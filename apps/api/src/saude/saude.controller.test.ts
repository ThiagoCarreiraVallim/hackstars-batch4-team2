import type { Db } from '@frota/db';
import { describe, expect, it, vi } from 'vitest';
import { SaudeController } from './saude.controller';

describe('SaudeController', () => {
  it('ok quando o banco responde', async () => {
    const db = { execute: vi.fn().mockResolvedValue([]) } as unknown as Db;
    expect(await new SaudeController(db).verificar()).toEqual({ status: 'ok', banco: 'ok' });
  });

  it('degradado quando o banco falha', async () => {
    const db = { execute: vi.fn().mockRejectedValue(new Error('sem conexão')) } as unknown as Db;
    expect(await new SaudeController(db).verificar()).toEqual({
      status: 'degradado',
      banco: 'erro',
    });
  });
});
