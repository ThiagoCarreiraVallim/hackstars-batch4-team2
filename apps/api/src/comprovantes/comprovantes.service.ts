import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import { ComprovantesRepositorio } from './comprovantes.repositorio';
import type { ComprovanteResposta, CriarComprovante } from './comprovantes.schema';

@Injectable()
export class ComprovantesService {
  constructor(
    private readonly repo: ComprovantesRepositorio,
    private readonly evidencias: EvidenciasService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async registrar(
    { foto, ...dados }: CriarComprovante,
    ator: string,
    agora = new Date(),
  ): Promise<ComprovanteResposta | Repetido<ComprovanteResposta>> {
    if (dados.idMensagem) {
      const existente = await this.repo.porIdMensagem(dados.idMensagem);
      if (existente) return repetido(existente);
    }
    const id = randomUUID();
    const gravada = foto ? await this.evidencias.gravarBase64('comprovantes', id, foto) : null;
    const comprovante = await this.repo.criar({ ...dados, id, foto: gravada }, agora);
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'comprovante.registrado',
      entidade: 'comprovante_abastecimento',
      entidadeId: comprovante.id,
      dados: {
        veiculoId: comprovante.veiculoId,
        litros: comprovante.litros,
        valor: comprovante.valor,
        fotoSha256: comprovante.fotoSha256,
        atendimentoId: comprovante.atendimentoId,
      },
    });
    return comprovante;
  }
}
