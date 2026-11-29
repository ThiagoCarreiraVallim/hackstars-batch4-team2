// Usuários de demonstração do Logto (`demo_<papel>`, criados pelo `pnpm logto:bootstrap` com
// LOGTO_DEMO_PASSWORD). Dados SIMULADOS.
import { ROLE_LABELS, type Role } from './rbac';

/**
 * Celular do condutor da demo no seed (João Pereira da Silva, packages/db/src/seed-cenario.ts),
 * só dígitos como o Logto guarda. O `demo_condutor` nasce com ele, e a API liga o usuário ao
 * cadastro da pessoa pelo telefone no primeiro acesso, sem ajuste à mão no banco.
 */
export const TELEFONE_DEMO_CONDUTOR = '5566999990001';

export interface UsuarioDemo {
  username: string;
  password: string;
  name: string;
  primaryPhone?: string;
}

/** Corpo do `POST /api/users` do Logto para o usuário demo de um papel. */
export function usuarioDemo(role: Role, password: string): UsuarioDemo {
  return {
    username: `demo_${role}`,
    password,
    name: `Demo ${ROLE_LABELS[role]}`,
    ...(role === 'condutor' ? { primaryPhone: TELEFONE_DEMO_CONDUTOR } : {}),
  };
}
