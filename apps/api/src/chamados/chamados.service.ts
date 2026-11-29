import { randomUUID } from 'node:crypto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import { ChamadosRepositorio } from './chamados.repositorio';
import type { ChamadoResposta, CriarChamado, FiltrosChamados } from './chamados.schema';

/** Pelo WhatsApp a foto do problema é obrigatória; os outros canais seguem com foto opcional. */
export const MSG_CHAMADO_WHATSAPP_SEM_FOTO =
  'Chamado aberto pelo WhatsApp precisa de pelo menos uma foto do problema (campo foto).';

@Injectable()
export class ChamadosService {
  constructor(
    private readonly repo: ChamadosRepositorio,
    private readonly evidencias: EvidenciasService,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosChamados): Promise<ChamadoResposta[]> {
    return this.repo.listar(filtros);
  }

  async abrir(
    { foto, ...dados }: CriarChamado,
    ator: string,
    agora = new Date(),
  ): Promise<ChamadoResposta | Repetido<ChamadoResposta>> {
    if (dados.origem === 'whatsapp' && !foto) {
      throw new BadRequestException(MSG_CHAMADO_WHATSAPP_SEM_FOTO);
    }
    if (dados.idMensagem) {
      const existente = await this.repo.porIdMensagem(dados.idMensagem);
      if (existente) return repetido(existente);
    }
    const id = randomUUID();
    const gravada = foto ? await this.evidencias.gravarBase64('chamados', id, foto) : null;
    const chamado = await this.repo.criar({ ...dados, id, foto: gravada }, agora);
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'chamado.aberto',
      entidade: 'chamado',
      entidadeId: chamado.id,
      dados: {
        veiculoId: chamado.veiculoId,
        categoria: chamado.categoria,
        prioridade: chamado.prioridade,
        canal: chamado.canal,
        atendimentoId: chamado.atendimentoId,
        fotoSha256: chamado.fotoSha256,
      },
    });
    return chamado;
  }
}
