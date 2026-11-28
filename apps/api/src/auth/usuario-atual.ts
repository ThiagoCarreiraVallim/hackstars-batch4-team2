import type { Papel } from '@frota/domain';
import { SetMetadata, createParamDecorator, type ExecutionContext } from '@nestjs/common';

/** Quem fez a requisição: pessoa logada pelo Logto ou o token de serviço (agente/MCP). */
export interface Autenticado {
  tipo: 'pessoa' | 'servico';
  /** id em `usuarios` (null para o token de serviço). */
  usuarioId: string | null;
  /** `sub` do Logto (null para o token de serviço). */
  logtoId: string | null;
  nome: string | null;
  email: string | null;
  papel: Papel | null;
  papeis: string[];
  escopos: string[];
  condutorId: string | null;
  filialId: string | null;
}

export const SERVICO: Autenticado = Object.freeze({
  tipo: 'servico',
  usuarioId: null,
  logtoId: null,
  nome: 'Token de serviço',
  email: null,
  papel: null,
  papeis: [],
  escopos: [],
  condutorId: null,
  filialId: null,
}) as Autenticado;

/** Valor de `atorId` no audit_log. */
export function atorId(usuario: Autenticado): string {
  return usuario.logtoId ?? 'servico';
}

export interface RequisicaoAutenticada {
  usuario?: Autenticado;
}

export function extrairUsuario(_dado: unknown, ctx: ExecutionContext): Autenticado {
  const usuario = ctx.switchToHttp().getRequest<RequisicaoAutenticada>().usuario;
  if (!usuario) throw new Error('Rota sem AuthGuard: use @UsuarioAtual() só em rota protegida.');
  return usuario;
}

/** Injeta o `Autenticado` da requisição: `metodo(@UsuarioAtual() usuario: Autenticado)`. */
export const UsuarioAtual = createParamDecorator(extrairUsuario);

export const PUBLICO = 'frota:publico';
/** Rota aberta, sem token (ex.: GET /saude). */
export const Publico = () => SetMetadata(PUBLICO, true);
