import type { Role } from '@frota/auth';
import { ForbiddenException } from '@nestjs/common';
import { DESENVOLVIMENTO, type Autenticado } from './usuario-atual';

/**
 * Exige um papel do Logto além do escopo (@ExigeEscopo). A sessão DESENVOLVIMENTO
 * (AUTH_DISABLED=1, só fora de produção) passa, como já passa em todos os escopos.
 */
export function exigirPapel(usuario: Autenticado, papel: Role, mensagem: string): void {
  if (usuario === DESENVOLVIMENTO) return;
  if (usuario.tipo !== 'pessoa' || !usuario.papeis.includes(papel)) {
    throw new ForbiddenException(mensagem);
  }
}
