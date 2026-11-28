import { randomUUID } from 'node:crypto';
import {
  AtendimentosRepositorio,
  type MudancaAtendimento,
  type NovoAtendimento,
} from '../atendimentos/atendimentos.repositorio';
import type {
  AtendimentoResposta,
  FiltrosAtendimentos,
  Vinculados,
} from '../atendimentos/atendimentos.schema';

export class AtendimentosRepositorioFalso extends AtendimentosRepositorio {
  readonly linhas: AtendimentoResposta[] = [];
  /** Códigos já usados por ordens de serviço (outra tabela, mesma sequência). */
  readonly codigosOs: string[] = [];
  /** Força N erros de código duplicado no criar (simula corrida). */
  colisoes = 0;

  async listar(f: FiltrosAtendimentos) {
    return this.linhas
      .filter(
        (a) =>
          (!f.situacao || a.situacao === f.situacao) &&
          (!f.pessoaId || a.pessoaId === f.pessoaId) &&
          (!f.veiculoId || a.veiculoId === f.veiculoId) &&
          (!f.canal || a.canal === f.canal) &&
          (!f.desde || a.abertoEm >= f.desde) &&
          (!f.ate || a.abertoEm < f.ate),
      )
      .sort((a, b) => b.abertoEm.getTime() - a.abertoEm.getTime())
      .slice(f.offset, f.offset + f.limite)
      .map((a) => structuredClone(a));
  }

  async porId(id: string) {
    const a = this.linhas.find((x) => x.id === id);
    return a ? structuredClone(a) : null;
  }

  async porIdMensagem(idMensagem: string) {
    const a = this.linhas.find((x) => x.idMensagem === idMensagem);
    return a ? structuredClone(a) : null;
  }

  async ultimoCodigoDoDia(dia: string) {
    const doDia = [...this.linhas.map((a) => a.codigo), ...this.codigosOs]
      .filter((c) => c.startsWith(`OS-${dia}-`))
      .sort();
    return doDia.at(-1) ?? null;
  }

  async criar(d: NovoAtendimento, agora: Date) {
    if (this.colisoes > 0) {
      this.colisoes--;
      this.codigosOs.push(d.codigo);
      throw { code: '23505', constraint_name: 'atendimentos_codigo_unique' };
    }
    const novo: AtendimentoResposta = {
      id: randomUUID(),
      codigo: d.codigo,
      pessoaId: d.pessoaId,
      pessoaNome: 'Thiago Vallim',
      veiculoId: d.veiculoId ?? null,
      veiculoPlaca: d.veiculoId ? 'RQP3E45' : null,
      canal: d.canal,
      situacao: 'aberto',
      assunto: d.assunto ?? null,
      categoria: d.categoria ?? null,
      prioridade: d.prioridade,
      resumo: null,
      responsavel: null,
      idMensagem: d.idMensagem,
      abertoEm: agora,
      atualizadoEm: agora,
      encerradoEm: null,
      simulado: false,
    };
    this.linhas.push(novo);
    return structuredClone(novo);
  }

  async atualizar(id: string, mudanca: MudancaAtendimento, agora: Date) {
    const a = this.linhas.find((x) => x.id === id);
    if (!a) return null;
    Object.assign(a, mudanca, { atualizadoEm: agora });
    return structuredClone(a);
  }

  async vinculados(): Promise<Vinculados> {
    return { chamados: [], checklists: [], utilizacoes: [], registrosKm: [], comprovantes: [] };
  }
}
