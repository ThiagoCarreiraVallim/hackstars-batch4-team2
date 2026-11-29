import { SCOPE_NAMES, type Scope } from '@frota/auth';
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
  /** Senha temporária: só GET /me e POST /me/senha respondem até a troca (#56). */
  trocarSenha: boolean;
  papel: Papel | null;
  papeis: string[];
  escopos: string[];
  condutorId: string | null;
  filialId: string | null;
  /** Setores que o gestor de filial acompanha (C4, `usuario_departamentos`). */
  departamentoIds: string[];
  /** true = token delegado: o agente de IA falando pela pessoa (#99). */
  delegado?: boolean;
}

export const SERVICO: Autenticado = Object.freeze({
  tipo: 'servico',
  usuarioId: null,
  logtoId: null,
  nome: 'Token de serviço',
  email: null,
  trocarSenha: false,
  papel: null,
  papeis: [],
  escopos: [],
  condutorId: null,
  filialId: null,
  departamentoIds: [],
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

export const PERMITE_SENHA_TEMPORARIA = 'frota:permite-senha-temporaria';
/** Rota que responde mesmo com 	rocar_senha (GET /me e POST /me/senha). */
export const PermiteSenhaTemporaria = () => SetMetadata(PERMITE_SENHA_TEMPORARIA, true);

export const ESCOPO = 'frota:escopo';
/**
 * Exige um escopo de @frota/auth na rota ou no controller (checado no AuthGuard com `can()`).
 * Com mais de um, basta ter qualquer um deles (ex.: `veiculos:editar` ou `integracoes:gerir`).
 * Rota sem @ExigeEscopo continua só "está autenticado" (RBAC geral ainda é TODO).
 */
export const ExigeEscopo = (escopo: Scope, ...outros: Scope[]) =>
  SetMetadata(ESCOPO, outros.length > 0 ? [escopo, ...outros] : escopo);

/**
 * Quem chama sem token quando AUTH_DISABLED=1 (só fora de produção): sessão simulada do web.
 * Tem todos os escopos; no audit_log aparece como `dev`.
 */
export const DESENVOLVIMENTO: Autenticado = Object.freeze({
  tipo: 'pessoa',
  usuarioId: null,
  logtoId: 'dev',
  nome: 'Desenvolvimento (AUTH_DISABLED)',
  email: null,
  trocarSenha: false,
  papel: 'admin_ti',
  papeis: ['admin_ti'],
  escopos: [...SCOPE_NAMES],
  condutorId: null,
  filialId: null,
  departamentoIds: [],
}) as Autenticado;
