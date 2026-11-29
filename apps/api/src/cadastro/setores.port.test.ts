import { describe, expect, it, vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import type { EscopoRepositorio } from '../escopo/escopo.repositorio';
import { MSG_SETOR_DESCONTINUADO } from '../escopo/escopo.service';
import { SetoresDoGestorDrizzle } from './setores.port';

const ATIVO = { id: 'd1', nome: 'Serviços', ativo: true };
const ANTIGO = { id: 'd2', nome: 'Antigo', ativo: false };

function montar() {
  const escopo = {
    departamentosPorIds: vi.fn(async (ids: string[]) =>
      [ATIVO, ANTIGO].filter((d) => ids.includes(d.id)),
    ),
    definirSetores: vi.fn().mockResolvedValue(undefined),
  };
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const porta = new SetoresDoGestorDrizzle(
    escopo as unknown as EscopoRepositorio,
    auditoria as unknown as AuditoriaService,
  );
  return { escopo, auditoria, porta };
}

describe('SetoresDoGestorDrizzle', () => {
  it('grava em usuario_departamentos pelo repositório do escopo e audita', async () => {
    const { escopo, auditoria, porta } = montar();
    await porta.definir({ pessoaId: 'c1', usuarioId: 'u1' }, ['d1'], 'logto-ana');
    expect(escopo.definirSetores).toHaveBeenCalledWith('u1', ['d1'], 'logto-ana');
    expect(auditoria.registrar).toHaveBeenCalledWith({
      atorId: 'logto-ana',
      acao: 'gestor.setores_definidos',
      entidade: 'condutor',
      entidadeId: 'c1',
      dados: { departamentoIds: ['d1'], usuarioId: 'u1', pendente: false },
    });
  });

  it('sem usuário sincronizado: só audita, marcado como pendente', async () => {
    const { escopo, auditoria, porta } = montar();
    await porta.definir({ pessoaId: 'c1', usuarioId: null }, ['d1'], 'logto-ana');
    expect(escopo.definirSetores).not.toHaveBeenCalled();
    expect(auditoria.registrar.mock.calls[0]![0]).toMatchObject({
      dados: { usuarioId: null, pendente: true },
    });
  });

  it('validar: 422 para setor inexistente ou descontinuado', async () => {
    const { porta } = montar();
    await expect(porta.validar(['d1'])).resolves.toBeUndefined();
    await expect(porta.validar(['d1', 'x'])).rejects.toMatchObject({
      status: 422,
      message: 'Setor não encontrado.',
    });
    await expect(porta.validar(['d2'])).rejects.toMatchObject({
      status: 422,
      message: MSG_SETOR_DESCONTINUADO,
    });
  });
});
