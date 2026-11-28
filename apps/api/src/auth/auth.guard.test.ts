import type { ExecutionContext } from '@nestjs/common';
import { UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import { configTeste, ENV_TESTE } from '../__fixtures__/config';
import { AuthGuard, mesmoToken } from './auth.guard';
import { Publico, SERVICO } from './usuario-atual';
import type { UsuariosService } from './usuarios.service';

class Rotas {
  @Publico()
  aberta() {}
  fechada() {}
}

function ctx(handler: () => void, authorization?: string) {
  const req: Record<string, unknown> = { headers: { authorization } };
  const c = {
    getHandler: () => handler,
    getClass: () => Rotas,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
  return { c, req };
}

function montar(verificar = vi.fn()) {
  const garantir = vi.fn().mockResolvedValue({ tipo: 'pessoa', logtoId: 'sub-1' });
  const guard = new AuthGuard(new Reflector(), configTeste(), verificar, {
    garantir,
  } as unknown as UsuariosService);
  return { guard, garantir, verificar };
}

describe('AuthGuard', () => {
  it('libera rota @Publico sem token', async () => {
    const { guard } = montar();
    expect(await guard.canActivate(ctx(Rotas.prototype.aberta).c)).toBe(true);
  });

  it('exige Bearer nas outras', async () => {
    const { guard } = montar();
    await expect(guard.canActivate(ctx(Rotas.prototype.fechada).c)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('aceita o token de serviço', async () => {
    const { guard, verificar } = montar();
    const { c, req } = ctx(Rotas.prototype.fechada, `Bearer ${ENV_TESTE.API_SERVICE_TOKEN}`);
    expect(await guard.canActivate(c)).toBe(true);
    expect(req.usuario).toBe(SERVICO);
    expect(verificar).not.toHaveBeenCalled();
  });

  it('verifica o JWT do Logto e sincroniza o usuário', async () => {
    const verificado = { sub: 'sub-1', roles: [], scopes: [], clientId: null, payload: {} };
    const { guard, garantir } = montar(vi.fn().mockResolvedValue(verificado));
    const { c, req } = ctx(Rotas.prototype.fechada, 'Bearer jwt.valido.aqui');
    expect(await guard.canActivate(c)).toBe(true);
    expect(garantir).toHaveBeenCalledWith(verificado);
    expect(req.usuario).toMatchObject({ logtoId: 'sub-1' });
  });

  it('JWT inválido vira 401', async () => {
    const { guard } = montar(vi.fn().mockRejectedValue(new Error('expirado')));
    await expect(
      guard.canActivate(ctx(Rotas.prototype.fechada, 'Bearer ruim').c),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('compara tokens com tamanhos diferentes sem lançar', () => {
    expect(mesmoToken('a', 'a')).toBe(true);
    expect(mesmoToken('a', 'ab')).toBe(false);
  });
});
