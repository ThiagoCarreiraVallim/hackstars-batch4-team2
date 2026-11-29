// Setores que o gestor de filial acompanha (C4). Enquanto a tabela `usuario_departamentos`
// não existe no main, a implementação só registra a escolha no audit_log.
import { Injectable } from '@nestjs/common';
import { AuditoriaService } from '../core/auditoria.service';

export abstract class SetoresDoGestor {
  abstract definir(pessoaId: string, setorIds: string[], atorId: string): Promise<void>;
}

// TODO(C4): gravar em `usuario_departamentos` quando a issue do escopo por setor entrar.
@Injectable()
export class SetoresDoGestorAuditoria extends SetoresDoGestor {
  constructor(private readonly auditoria: AuditoriaService) {
    super();
  }

  async definir(pessoaId: string, setorIds: string[], atorId: string): Promise<void> {
    await this.auditoria.registrar({
      atorId,
      acao: 'gestor.setores_definidos',
      entidade: 'condutor',
      entidadeId: pessoaId,
      dados: { setorIds },
    });
  }
}
