import { describe, expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller';
import { SERVICO } from './usuario-atual';
import type { UsuariosService } from './usuarios.service';

describe('AuthController', () => {
  const sincronizarDoLogto = vi.fn().mockResolvedValue({ sincronizados: 3 });
  const controller = new AuthController({ sincronizarDoLogto } as unknown as UsuariosService);

  it('GET /me devolve quem está autenticado', () => {
    expect(controller.me(SERVICO)).toBe(SERVICO);
  });

  it('POST /auth/sincronizar usa o ator da requisição', async () => {
    const pessoa = { ...SERVICO, tipo: 'pessoa' as const, logtoId: 'sub-9' };
    expect(await controller.sincronizar(pessoa)).toEqual({ sincronizados: 3 });
    expect(sincronizarDoLogto).toHaveBeenCalledWith('sub-9');
  });
});
