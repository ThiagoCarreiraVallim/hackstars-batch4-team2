import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { scopesForRoles } from '@frota/auth';
import { describe, expect, it, vi } from 'vitest';
import { configTeste, ENV_TESTE } from '../__fixtures__/config';
import { AuthGuard, mesmoToken } from './auth.guard';
import { AssinadorDelegado } from './token-delegado';
import {
  DESENVOLVIMENTO,
  ExigeEscopo,
  ExigeEscopoDaPessoa,
  ExigeFuncao,
  PermiteSenhaTemporaria,
  Publico,
  SERVICO,
} from './usuario-atual';
import type { UsuariosService } from './usuarios.service';

class Rotas {
  @Publico()
  aberta() {}
  fechada() {}
  @PermiteSenhaTemporaria()
  troca() {}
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

function montar(verificar = vi.fn(), trocarSenha = false) {
  const garantir = vi.fn().mockResolvedValue({ tipo: 'pessoa', logtoId: 'sub-1', trocarSenha });
  const guard = new AuthGuard(new Reflector(), configTeste(), verificar, {
    garantir,
  } as unknown as UsuariosService);
  return { guard, garantir, verificar };
}

describe('AuthGuard', () => {
  it('com senha temporária só libera rota @PermiteSenhaTemporaria', async () => {
    const verificado = { sub: 'sub-1', roles: [], scopes: [], clientId: null, payload: {} };
    const { guard } = montar(vi.fn().mockResolvedValue(verificado), true);
    const erro = await guard
      .canActivate(ctx(Rotas.prototype.fechada, 'Bearer jwt').c)
      .catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ForbiddenException);
    expect((erro as ForbiddenException).getResponse()).toMatchObject({
      codigo: 'troca_de_senha_obrigatoria',
    });
    expect(await guard.canActivate(ctx(Rotas.prototype.troca, 'Bearer jwt').c)).toBe(true);
  });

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

describe('AuthGuard com @ExigeEscopo', () => {
  @ExigeEscopo('usuarios:gerir')
  class Gestao {
    rota() {}
  }
  const ctxGestao = (authorization?: string) => {
    const req: Record<string, unknown> = { headers: { authorization } };
    const c = {
      getHandler: () => Gestao.prototype.rota,
      getClass: () => Gestao,
      switchToHttp: () => ({ getRequest: () => req }),
    } as unknown as ExecutionContext;
    return { c, req };
  };
  const comPapeis = (papeis: string[], escopos: string[] = []) => {
    const guard = new AuthGuard(
      new Reflector(),
      configTeste(),
      vi.fn().mockResolvedValue({ sub: 's' }),
      {
        garantir: vi.fn().mockResolvedValue({ tipo: 'pessoa', logtoId: 's', papeis, escopos }),
      } as unknown as UsuariosService,
    );
    return guard;
  };

  it('libera quem tem o escopo pelo papel (gestao_frota) ou pelo token', async () => {
    await expect(comPapeis(['gestao_frota']).canActivate(ctxGestao('Bearer x').c)).resolves.toBe(
      true,
    );
    await expect(
      comPapeis(['condutor'], ['usuarios:gerir']).canActivate(ctxGestao('Bearer x').c),
    ).resolves.toBe(true);
  });

  it('com dois escopos, basta um (veiculos:editar ou integracoes:gerir)', async () => {
    @ExigeEscopo('veiculos:editar', 'integracoes:gerir')
    class Importacao {
      rota() {}
    }
    const ctx = {
      getHandler: () => Importacao.prototype.rota,
      getClass: () => Importacao,
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: 'Bearer x' } }) }),
    } as unknown as ExecutionContext;
    await expect(comPapeis(['gestao_frota']).canActivate(ctx)).resolves.toBe(true);
    // papel legado do #127 não tem escopo nenhum
    await expect(comPapeis(['admin_ti']).canActivate(ctx)).rejects.toThrow(
      'veiculos:editar ou integracoes:gerir',
    );
    await expect(comPapeis(['condutor']).canActivate(ctx)).rejects.toThrow(
      'veiculos:editar ou integracoes:gerir',
    );
  });

  it('nega (403) quem não tem o escopo e o token de serviço', async () => {
    await expect(
      comPapeis(['diretoria']).canActivate(ctxGestao('Bearer x').c),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      comPapeis([]).canActivate(ctxGestao(`Bearer ${ENV_TESTE.API_SERVICE_TOKEN}`).c),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('AuthGuard com @ExigeEscopoDaPessoa e @ExigeFuncao (#127)', () => {
  class Rotas127 {
    @ExigeEscopoDaPessoa('abastecimentos:ler')
    extrato() {}
    @ExigeFuncao('antes_depois')
    antesDepois() {}
  }
  const contexto = (handler: () => void, authorization = 'Bearer x') =>
    ({
      getHandler: () => handler,
      getClass: () => Rotas127,
      switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }),
    }) as unknown as ExecutionContext;
  const comPapel = (papel: string) =>
    new AuthGuard(new Reflector(), configTeste(), vi.fn().mockResolvedValue({ sub: 's' }), {
      garantir: vi.fn().mockResolvedValue({
        tipo: 'pessoa',
        logtoId: 's',
        papeis: [papel],
        escopos: scopesForRoles([papel]),
      }),
    } as unknown as UsuariosService);

  it.each([
    ['condutor', true],
    ['gestor_filial', true],
    ['gestao_frota', true],
    ['diretoria', false],
  ])('extrato de abastecimento: %s → %s', async (papel, pode) => {
    const r = comPapel(papel).canActivate(contexto(Rotas127.prototype.extrato));
    if (pode) await expect(r).resolves.toBe(true);
    else await expect(r).rejects.toThrow('abastecimentos:ler');
  });

  it('o token de serviço passa pelo @ExigeEscopoDaPessoa (o agente atende o condutor)', async () => {
    const guard = comPapel('diretoria');
    await expect(
      guard.canActivate(
        contexto(Rotas127.prototype.extrato, `Bearer ${ENV_TESTE.API_SERVICE_TOKEN}`),
      ),
    ).resolves.toBe(true);
  });

  it.each([
    ['condutor', false],
    ['gestor_filial', false],
    ['gestao_frota', true],
    ['diretoria', true],
  ])('antes x depois: %s → %s', async (papel, pode) => {
    const r = comPapel(papel).canActivate(contexto(Rotas127.prototype.antesDepois));
    if (pode) await expect(r).resolves.toBe(true);
    else await expect(r).rejects.toThrow('Ver antes x depois');
  });

  it('@ExigeFuncao nega o token de serviço e libera o DESENVOLVIMENTO', async () => {
    await expect(
      comPapel('gestao_frota').canActivate(
        contexto(Rotas127.prototype.antesDepois, `Bearer ${ENV_TESTE.API_SERVICE_TOKEN}`),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const dev = new AuthGuard(new Reflector(), configTeste({ AUTH_DISABLED: '1' }), vi.fn(), {
      garantir: vi.fn(),
    } as unknown as UsuariosService);
    const semToken = {
      getHandler: () => Rotas127.prototype.antesDepois,
      getClass: () => Rotas127,
      switchToHttp: () => ({ getRequest: () => ({ headers: {} }) }),
    } as unknown as ExecutionContext;
    await expect(dev.canActivate(semToken)).resolves.toBe(true);
  });
});

describe('AuthGuard com AUTH_DISABLED', () => {
  const guardCom = (env: Record<string, string>) =>
    new AuthGuard(new Reflector(), configTeste(env), vi.fn(), {
      garantir: vi.fn(),
    } as unknown as UsuariosService);

  it('sem token vira o usuário de desenvolvimento, fora de produção', async () => {
    const { c, req } = ctx(Rotas.prototype.fechada);
    expect(await guardCom({ AUTH_DISABLED: '1' }).canActivate(c)).toBe(true);
    expect(req.usuario).toBe(DESENVOLVIMENTO);
  });

  it('em produção continua exigindo token', async () => {
    await expect(
      guardCom({ AUTH_DISABLED: '1', NODE_ENV: 'production' }).canActivate(
        ctx(Rotas.prototype.fechada).c,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe('AuthGuard com token delegado (#99)', () => {
  const delegacao = {
    usuarioId: '00000000-0000-4000-8000-000000000001',
    logtoId: 'sub-gestor',
    nome: 'Gestor',
    papel: 'gestor_filial' as const,
    papeis: ['gestor_filial'],
    escopos: ['painel:ler'],
    filialId: '7a000000-0000-4000-8000-000000000001',
    departamentoIds: [],
    condutorId: null,
  };

  it('aceita o token assinado pela API sem passar pelo Logto nem pelo JIT', async () => {
    const { guard, garantir, verificar } = montar();
    const { token } = await new AssinadorDelegado(ENV_TESTE.API_SERVICE_TOKEN).assinar(delegacao);
    const { c, req } = ctx(Rotas.prototype.fechada, `Bearer ${token}`);
    expect(await guard.canActivate(c)).toBe(true);
    expect(req.usuario).toMatchObject({ tipo: 'pessoa', logtoId: 'sub-gestor', delegado: true });
    expect(verificar).not.toHaveBeenCalled();
    expect(garantir).not.toHaveBeenCalled();
  });

  it('expirado ou de outra chave = 401', async () => {
    const { guard } = montar();
    const antigo = new Date(Date.now() - 16 * 60_000);
    const vencido = await new AssinadorDelegado(ENV_TESTE.API_SERVICE_TOKEN).assinar(
      delegacao,
      antigo,
    );
    const outro = await new AssinadorDelegado('outra-chave-de-servico-com-32-chars!').assinar(
      delegacao,
    );
    for (const t of [vencido.token, outro.token]) {
      await expect(
        guard.canActivate(ctx(Rotas.prototype.fechada, `Bearer ${t}`).c),
      ).rejects.toThrow('Token delegado inválido ou expirado.');
    }
  });
});
