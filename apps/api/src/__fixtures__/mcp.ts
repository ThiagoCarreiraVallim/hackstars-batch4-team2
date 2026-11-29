// Sessões e dublês para os testes do /mcp (#99), sem banco.
import { scopesForRoles } from '@frota/auth';
import { artefatoSchema } from '@frota/domain';
import { expect } from 'vitest';
import type { Autenticado } from '../auth/usuario-atual';
import type { Ferramenta } from '../mcp/ferramenta';

export const F_SINOP = '7a000000-0000-4000-8000-000000000001';
export const F_SORRISO = '7a000000-0000-4000-8000-000000000002';
export const D_SERVICOS = '7a000000-0000-4000-8000-0000000000d1';
export const AGORA = new Date('2026-11-20T15:00:00Z');

/** Sessão como a do token delegado: escopos do papel, filial e setores do C4. */
export function sessao(papel: string, extra: Partial<Autenticado> = {}): Autenticado {
  return {
    tipo: 'pessoa',
    usuarioId: `00000000-0000-4000-8000-00000000000${papel.length % 10}`,
    logtoId: `sub-${papel}`,
    nome: `Teste ${papel}`,
    email: null,
    trocarSenha: false,
    papel: papel as Autenticado['papel'],
    papeis: [papel],
    escopos: scopesForRoles([papel]),
    condutorId: null,
    filialId: papel === 'gestor_filial' || papel === 'condutor' ? F_SINOP : null,
    departamentoIds: [],
    delegado: true,
    ...extra,
  };
}

export const GESTOR = sessao('gestor_filial');
export const FROTA = sessao('gestao_frota');
export const DIRETORIA = sessao('diretoria');
export const CONDUTOR = sessao('condutor');

/** Roda a ferramenta como o McpService (entrada em snake_case) e valida o artefato. */
export async function rodar(
  f: Ferramenta,
  args: Record<string, unknown>,
  usuario: Autenticado = FROTA,
  agora = AGORA,
) {
  const { chavesParaCamel } = await import('../comum/caixa');
  const r = await f.executar(f.entrada.parse(chavesParaCamel(args)), { usuario, agora });
  const a = artefatoSchema.safeParse(r.artefato);
  expect(a.success, a.error?.message).toBe(true);
  expect(r.artefato.kind).toBe(f.artefato);
  return r;
}

export const porNome = (lista: Ferramenta[], nome: string) => {
  const f = lista.find((x) => x.nome === nome);
  if (!f) throw new Error(`ferramenta ${nome} não existe`);
  return f;
};
