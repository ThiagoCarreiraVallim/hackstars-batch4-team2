// Setores que o gestor de filial acompanha (C4): departamentos gravados em
// `usuario_departamentos` pelo mesmo repositório do PUT /usuarios/:logtoId/departamentos.
import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { AuditoriaService } from '../core/auditoria.service';
import { EscopoRepositorio } from '../escopo/escopo.repositorio';
import { MSG_SETOR_DESCONTINUADO } from '../escopo/escopo.service';

export interface GestorAlvo {
  pessoaId: string;
  /** Linha em `usuarios` da pessoa; null = ainda sem conta sincronizada. */
  usuarioId: string | null;
}

export abstract class SetoresDoGestor {
  /** 422 se algum departamento não existe ou está descontinuado. */
  abstract validar(departamentoIds: string[]): Promise<void>;
  /** Substitui os setores do usuário da pessoa. Sem usuário: só fica no audit_log. */
  abstract definir(alvo: GestorAlvo, departamentoIds: string[], atorId: string): Promise<void>;
}

@Injectable()
export class SetoresDoGestorDrizzle extends SetoresDoGestor {
  constructor(
    private readonly escopo: EscopoRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {
    super();
  }

  async validar(departamentoIds: string[]): Promise<void> {
    const encontrados = await this.escopo.departamentosPorIds(departamentoIds);
    if (encontrados.length !== new Set(departamentoIds).size) {
      throw new UnprocessableEntityException('Setor não encontrado.');
    }
    if (encontrados.some((d) => !d.ativo)) {
      throw new UnprocessableEntityException(MSG_SETOR_DESCONTINUADO);
    }
  }

  async definir(alvo: GestorAlvo, departamentoIds: string[], atorId: string): Promise<void> {
    if (alvo.usuarioId) {
      await this.escopo.definirSetores(alvo.usuarioId, departamentoIds, atorId);
    }
    await this.auditoria.registrar({
      atorId,
      acao: 'gestor.setores_definidos',
      entidade: 'condutor',
      entidadeId: alvo.pessoaId,
      dados: { departamentoIds, usuarioId: alvo.usuarioId, pendente: !alvo.usuarioId },
    });
  }
}
