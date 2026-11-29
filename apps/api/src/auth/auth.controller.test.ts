import { describe, expect, it, vi } from 'vitest';
import { AuthController } from './auth.controller';
import type { TokenDelegadoService } from './token-delegado.service';
import { SERVICO } from './usuario-atual';
import type { UsuariosService } from './usuarios.service';

describe('AuthController', () => {
  const sincronizarDoLogto = vi.fn().mockResolvedValue({ sincronizados: 3 });
  const emitir = vi.fn().mockResolvedValue({ token: 't' });
  const controller = new AuthController(
    { sincronizarDoLogto } as unknown as UsuariosService,
    { emitir } as unknown as TokenDelegadoService,
  );

  it('GET /me devolve quem está autenticado', () => {
    expect(controller.me(SERVICO)).toBe(SERVICO);
  });

  it('POST /auth/sincronizar usa o ator da requisição', async () => {
    const pessoa = { ...SERVICO, tipo: 'pessoa' as const, logtoId: 'sub-9' };
    expect(await controller.sincronizar(pessoa)).toEqual({ sincronizados: 3 });
    expect(sincronizarDoLogto).toHaveBeenCalledWith('sub-9');
  });

  it('POST /auth/token-delegado repassa o usuário e quem pede', async () => {
    const id = '00000000-0000-4000-8000-000000000001';
    expect(await controller.tokenDelegado({ usuarioId: id }, SERVICO)).toEqual({ token: 't' });
    expect(emitir).toHaveBeenCalledWith(id, SERVICO);
  });
});
