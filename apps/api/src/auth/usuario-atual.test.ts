import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it } from 'vitest';
import {
  DESENVOLVIMENTO,
  ESCOPO,
  ExigeEscopo,
  PUBLICO,
  Publico,
  SERVICO,
  atorId,
  extrairUsuario,
} from './usuario-atual';

const ctx = (usuario?: unknown) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ usuario }) }) }) as unknown as ExecutionContext;

describe('usuário atual', () => {
  it('extrai o usuário da requisição', () => {
    expect(extrairUsuario(undefined, ctx(SERVICO))).toBe(SERVICO);
    expect(() => extrairUsuario(undefined, ctx())).toThrow(/AuthGuard/);
  });

  it('ator da auditoria: sub do Logto ou servico', () => {
    expect(atorId(SERVICO)).toBe('servico');
    expect(atorId({ ...SERVICO, tipo: 'pessoa', logtoId: 'abc' })).toBe('abc');
  });

  it('@Publico marca a rota', () => {
    class Rotas {
      @Publico()
      aberta() {}
    }
    expect(new Reflector().get(PUBLICO, Rotas.prototype.aberta)).toBe(true);
  });

  it('@ExigeEscopo marca o escopo e o usuário de desenvolvimento tem todos', () => {
    @ExigeEscopo('usuarios:gerir')
    class Rotas {}
    expect(new Reflector().get(ESCOPO, Rotas)).toBe('usuarios:gerir');
    expect(DESENVOLVIMENTO.escopos).toContain('usuarios:gerir');
    expect(atorId(DESENVOLVIMENTO)).toBe('dev');
  });
});
