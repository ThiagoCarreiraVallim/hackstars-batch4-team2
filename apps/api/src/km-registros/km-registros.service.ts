import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import { KmRegistrosRepositorio } from './km-registros.repositorio';
import type { CriarRegistroKm, RegistroKmResposta } from './km-registros.schema';

@Injectable()
export class KmRegistrosService {
  constructor(
    private readonly repo: KmRegistrosRepositorio,
    private readonly evidencias: EvidenciasService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async registrar(
    { foto, ...dados }: CriarRegistroKm,
    ator: string,
    agora = new Date(),
  ): Promise<RegistroKmResposta | Repetido<RegistroKmResposta>> {
    if (dados.idMensagem) {
      const existente = await this.repo.porIdMensagem(dados.idMensagem);
      if (existente) return repetido(existente);
    }
    const id = randomUUID();
    const gravada = foto ? await this.evidencias.gravarBase64('km', id, foto) : null;
    const fonte = gravada && dados.fonte === 'texto' ? 'foto' : dados.fonte;
    const registro = await this.repo.criar({ ...dados, fonte, id, foto: gravada }, agora);
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'km.registrado',
      entidade: 'registro_km',
      entidadeId: registro.id,
      dados: {
        veiculoId: registro.veiculoId,
        km: registro.km,
        fonte: registro.fonte,
        fotoSha256: registro.fotoSha256,
        atendimentoId: registro.atendimentoId,
      },
    });
    return registro;
  }
}
