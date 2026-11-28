import { ChamadosRepositorio, type NovoChamado } from '../chamados/chamados.repositorio';
import type { ChamadoResposta, FiltrosChamados } from '../chamados/chamados.schema';

export class ChamadosRepositorioFalso extends ChamadosRepositorio {
  readonly linhas: ChamadoResposta[] = [];

  async listar(f: FiltrosChamados) {
    return this.linhas
      .filter(
        (c) =>
          (!f.veiculoId || c.veiculoId === f.veiculoId) &&
          (!f.abertoPor || c.abertoPor === f.abertoPor) &&
          (!f.status || c.status === f.status) &&
          (!f.atendimentoId || c.atendimentoId === f.atendimentoId),
      )
      .slice(f.offset, f.offset + f.limite);
  }

  async porIdMensagem(idMensagem: string) {
    return this.linhas.find((c) => c.idMensagem === idMensagem) ?? null;
  }

  async criar(d: NovoChamado, agora: Date) {
    const novo: ChamadoResposta = {
      id: d.id,
      veiculoId: d.veiculoId ?? null,
      abertoPor: d.abertoPor,
      canal: d.origem,
      categoria: d.categoria,
      prioridade: d.prioridade,
      status: 'aberto',
      slaHoras: 24,
      responsavel: null,
      descricao: d.descricao,
      abertoEm: agora,
      resolvidoEm: null,
      idMensagem: d.idMensagem ?? null,
      atendimentoId: d.atendimentoId ?? null,
      temFoto: d.foto !== null,
      fotoSha256: d.foto?.sha256 ?? null,
      simulado: false,
    };
    this.linhas.push(novo);
    return novo;
  }
}
