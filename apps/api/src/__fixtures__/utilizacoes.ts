import { randomUUID } from 'node:crypto';
import { dentroDaRestricao, type Restricao } from '@frota/auth';
import { decidirPosse } from '@frota/domain';
import { SEM_RESTRICAO } from '../comum/escopo-sql';
import {
  UtilizacoesRepositorio,
  type CondutorPassagem,
  type ResultadoPassagem,
  type ResultadoUtilizacao,
  type VeiculoArea,
} from '../utilizacoes/utilizacoes.repositorio';
import type {
  CriarUtilizacao,
  FiltrosPosses,
  FiltrosUtilizacoes,
  Passagem,
  PosseListada,
  PosseResposta,
  UtilizacaoResposta,
} from '../utilizacoes/utilizacoes.schema';
import { NAO_EXISTE } from './cenario';
import { FILIAL_SINOP } from './veiculos';

/** Mesma semântica do Drizzle: decidirPosse + saída sem retorno + km. */
export class UtilizacoesRepositorioFalso extends UtilizacoesRepositorio {
  readonly linhas: UtilizacaoResposta[] = [];
  readonly possesLista: PosseResposta[] = [];
  readonly kms: { veiculoId: string; km: number }[] = [];

  async porIdMensagem(idMensagem: string) {
    return this.linhas.find((u) => u.idMensagem === idMensagem) ?? null;
  }

  async posseAberta(veiculoId: string) {
    return this.possesLista.find((p) => p.veiculoId === veiculoId && p.fim === null) ?? null;
  }

  private abrir(veiculoId: string, condutorId: string, km: number | null, agora: Date) {
    const p: PosseResposta = {
      id: randomUUID(),
      veiculoId,
      condutorId,
      inicio: agora,
      fim: null,
      kmInicio: km,
      kmFim: null,
    };
    this.possesLista.push(p);
    return p;
  }

  async registrar(d: CriarUtilizacao, agora: Date): Promise<ResultadoUtilizacao> {
    const aberta = await this.posseAberta(d.veiculoId);
    const decisao = decidirPosse({ tipo: d.tipo, condutorId: d.condutorId, posseAberta: aberta });
    let posse = aberta;
    if (decisao.acao === 'encerrar' && aberta) {
      Object.assign(aberta, { fim: agora, kmFim: d.km });
      posse = null;
    } else if (decisao.acao === 'abrir') {
      if (aberta) Object.assign(aberta, { fim: agora, kmFim: d.km });
      posse = this.abrir(d.veiculoId, d.condutorId, d.km, agora);
    }
    const saida =
      d.tipo === 'retorno'
        ? this.linhas
            .filter(
              (u) =>
                u.tipo === 'saida' &&
                u.veiculoId === d.veiculoId &&
                u.condutorId === d.condutorId &&
                !this.linhas.some((r) => r.saidaId === u.id),
            )
            .at(-1)
        : undefined;
    const utilizacao: UtilizacaoResposta = {
      id: randomUUID(),
      veiculoId: d.veiculoId,
      condutorId: d.condutorId,
      tipo: d.tipo,
      saidaId: saida?.id ?? null,
      km: d.km,
      combustivel: d.combustivel,
      itinerario: d.itinerario ?? null,
      finalidade: d.finalidade ?? null,
      passageiros: d.passageiros ?? null,
      declaracaoDevolucao: d.declaracaoDevolucao,
      latitude: d.latitude ?? null,
      longitude: d.longitude ?? null,
      origem: d.origem,
      idMensagem: d.idMensagem ?? null,
      atendimentoId: d.atendimentoId ?? null,
      registradoEm: agora,
    };
    this.linhas.push(utilizacao);
    this.kms.push({ veiculoId: d.veiculoId, km: d.km });
    return { utilizacao, posse: posse ? { ...posse } : null, decisao };
  }

  async listar(f: FiltrosUtilizacoes) {
    return this.linhas.filter(
      (u) =>
        (!f.veiculoId || u.veiculoId === f.veiculoId) &&
        (!f.condutorId || u.condutorId === f.condutorId) &&
        (!f.tipo || u.tipo === f.tipo),
    );
  }

  async passar(d: Passagem, agora: Date): Promise<ResultadoPassagem> {
    const aberta = await this.posseAberta(d.veiculoId);
    const decisao = decidirPosse({
      tipo: 'passagem',
      condutorId: d.paraCondutorId,
      posseAberta: aberta,
    });
    if (decisao.acao !== 'abrir') return { encerrada: null, aberta: aberta!, decisao };
    if (aberta) Object.assign(aberta, { fim: agora, kmFim: d.km ?? null });
    const nova = this.abrir(d.veiculoId, d.paraCondutorId, d.km ?? null, agora);
    return { encerrada: aberta ? { ...aberta } : null, aberta: nova, decisao };
  }

  async posses(f: FiltrosPosses, area: Restricao = SEM_RESTRICAO): Promise<PosseListada[]> {
    return this.possesLista
      .filter(
        (p) =>
          (!f.veiculoId || p.veiculoId === f.veiculoId) &&
          (!f.condutorId || p.condutorId === f.condutorId) &&
          (!f.abertas || p.fim === null) &&
          dentroDaRestricao(this.areaDoVeiculo(p.veiculoId), area),
      )
      .map((p) => ({ ...p, condutorNome: this.nomes.get(p.condutorId) ?? 'Condutor' }));
  }

  /** Veículos do cenário: todos em Sinop, sem setor, salvo o que o teste trocar aqui. */
  readonly areas = new Map<string, VeiculoArea>();
  /** Quem pode receber numa passagem (padrão: ativo em Sinop, CNH válida). */
  readonly condutores = new Map<string, CondutorPassagem>();
  readonly nomes = new Map<string, string>();

  private areaDoVeiculo(id: string): VeiculoArea {
    return this.areas.get(id) ?? { id, filialId: FILIAL_SINOP, departamentoId: null };
  }

  async veiculoArea(id: string) {
    return id === NAO_EXISTE ? null : this.areaDoVeiculo(id);
  }

  async condutorPassagem(id: string) {
    if (id === NAO_EXISTE) return null;
    return (
      this.condutores.get(id) ?? {
        id,
        filialId: FILIAL_SINOP,
        departamentoId: null,
        ativo: true,
        cadastroBloqueado: false,
        cnhValidade: new Date('2030-01-01T00:00:00Z'),
      }
    );
  }
}
