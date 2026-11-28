import {
  ComprovantesRepositorio,
  type NovoComprovante,
} from '../comprovantes/comprovantes.repositorio';
import type { ComprovanteResposta } from '../comprovantes/comprovantes.schema';

export class ComprovantesRepositorioFalso extends ComprovantesRepositorio {
  readonly linhas: ComprovanteResposta[] = [];

  async porIdMensagem(idMensagem: string) {
    return this.linhas.find((c) => c.idMensagem === idMensagem) ?? null;
  }

  async criar(d: NovoComprovante, agora: Date) {
    const novo: ComprovanteResposta = {
      id: d.id,
      veiculoId: d.veiculoId,
      condutorId: d.condutorId,
      abastecimentoId: null,
      observacao: d.observacao,
      litros: d.litros ?? null,
      valor: d.valor ?? null,
      km: d.km ?? null,
      fotoSha256: d.foto?.sha256 ?? null,
      fotoMimetype: d.foto?.mimetype ?? null,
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
