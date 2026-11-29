import { can } from '@frota/auth';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { kmSchema } from '../km-registros/km-registros.schema';
import { ChecklistKmRepositorio } from './checklist-km.repositorio';

export const corrigirKmSchema = z.object({
  km: kmSchema,
  /** ia = o condutor aceitou o km lido do painel; condutor = manteve o digitado. */
  fonte: z.enum(['ia', 'condutor']),
});
export type CorrigirKm = z.output<typeof corrigirKmSchema>;

/** Quem fez o checklist corrige até 2 h depois de `realizado_em`. */
export const JANELA_CORRECAO_KM_MS = 2 * 60 * 60 * 1000;

@Injectable()
export class ChecklistKmService {
  constructor(
    private readonly repo: ChecklistKmRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  async corrigir(id: string, { km, fonte }: CorrigirKm, usuario: Autenticado, agora = new Date()) {
    const ck = await this.repo.checklist(id);
    if (!ck) throw new NotFoundException('Checklist não encontrado.');
    const quem = { scopes: usuario.escopos, roles: usuario.papeis };
    const gestao = can(quem, 'checklists:ler') && can(quem, 'veiculos:editar');
    const autor = usuario.condutorId != null && usuario.condutorId === ck.condutorId;
    if (!gestao && !autor) {
      throw new ForbiddenException('Só quem fez o checklist pode corrigir o km.');
    }
    if (!gestao && agora.getTime() - ck.realizadoEm.getTime() > JANELA_CORRECAO_KM_MS) {
      throw new ConflictException('Prazo para corrigir o km encerrado.');
    }
    const anterior = await this.repo.kmAnterior(ck.veiculoId, ck.criadoEm);
    if (km < anterior) {
      throw new BadRequestException(
        `O km não pode ser menor que o último registrado (${anterior} km).`,
      );
    }
    await this.repo.corrigir(
      { checklistId: ck.id, veiculoId: ck.veiculoId, condutorId: ck.condutorId, km },
      agora,
    );
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'checklist.km_corrigido',
      entidade: 'checklist',
      entidadeId: ck.id,
      dados: { de: ck.km, para: km, fonte },
    });
    return { id: ck.id, km, fonte };
  }
}
