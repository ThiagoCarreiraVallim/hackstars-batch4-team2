import {
  KmRegistrosRepositorio,
  type NovoRegistroKm,
} from '../km-registros/km-registros.repositorio';
import type { RegistroKmResposta } from '../km-registros/km-registros.schema';

export class KmRegistrosRepositorioFalso extends KmRegistrosRepositorio {
  readonly linhas: RegistroKmResposta[] = [];

  async porIdMensagem(idMensagem: string) {
    return this.linhas.find((r) => r.idMensagem === idMensagem) ?? null;
  }

  async criar(d: NovoRegistroKm, agora: Date) {
    const novo: RegistroKmResposta = {
      id: d.id,
      veiculoId: d.veiculoId,
      condutorId: d.condutorId,
      km: d.km,
      fonte: d.fonte,
      fotoSha256: d.foto?.sha256 ?? null,
      origem: d.origem,
      idMensagem: d.idMensagem ?? null,
      atendimentoId: d.atendimentoId ?? null,
      registradoEm: agora,
      revisao: 'pendente',
    };
    this.linhas.push(novo);
    return novo;
  }
}
