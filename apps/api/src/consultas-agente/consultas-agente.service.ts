import { Injectable } from '@nestjs/common';
import { ConsultasAgenteRepositorio } from './consultas-agente.repositorio';
import type {
  AbastecimentoResposta,
  FiltrosAbastecimentosVeiculo,
  FiltrosMultas,
  FiltrosRevisoesVeiculo,
  MultaResposta,
  RevisaoResposta,
} from './consultas-agente.schema';

/** Leitura pura: veículo sem registro devolve lista vazia (o agente trata igual). */
@Injectable()
export class ConsultasAgenteService {
  constructor(private readonly repo: ConsultasAgenteRepositorio) {}

  abastecimentos(
    veiculoId: string,
    filtros: FiltrosAbastecimentosVeiculo,
  ): Promise<AbastecimentoResposta[]> {
    return this.repo.abastecimentos(veiculoId, filtros);
  }

  revisoes(veiculoId: string, filtros: FiltrosRevisoesVeiculo): Promise<RevisaoResposta[]> {
    return this.repo.revisoes(veiculoId, filtros);
  }

  multas(filtros: FiltrosMultas): Promise<MultaResposta[]> {
    return this.repo.multas(filtros);
  }
}
