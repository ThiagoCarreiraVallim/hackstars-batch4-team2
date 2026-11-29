import { calcularConsumo, escolherRegraAbastecimento, faixaKmL } from '@frota/domain';
import { Injectable } from '@nestjs/common';
import type { Autenticado } from '../auth/usuario-atual';
import { restricaoDaSessao } from '../comum/escopo-sql';
import { AbastecimentosRepositorio, type LinhaConsumo } from './abastecimentos.repositorio';
import type {
  AbastecimentoResposta,
  ConsumoResposta,
  FiltrosAbastecimentos,
  FiltrosConsumo,
} from './abastecimentos.schema';

@Injectable()
export class AbastecimentosService {
  constructor(private readonly repo: AbastecimentosRepositorio) {}

  /** Escopo C4: pelo veículo (filial e setor dele); fora do escopo, lista vazia. */
  async listar(
    filtros: FiltrosAbastecimentos,
    usuario: Autenticado,
  ): Promise<AbastecimentoResposta[]> {
    const restricao = restricaoDaSessao(filtros, usuario);
    if (restricao.vazio) return [];
    return this.repo.listar(filtros, restricao);
  }

  /** Consumo km/l por veículo no período, com a faixa da regra que vale para ele (F14). */
  async consumo(filtros: FiltrosConsumo, usuario: Autenticado): Promise<ConsumoResposta[]> {
    const restricao = restricaoDaSessao(filtros, usuario);
    if (restricao.vazio) return [];
    const [linhas, regras] = await Promise.all([
      this.repo.paraConsumo(filtros, restricao),
      this.repo.regrasAtivas(),
    ]);
    const porVeiculo = new Map<string, LinhaConsumo[]>();
    for (const l of linhas) {
      const grupo = porVeiculo.get(l.veiculoId);
      if (grupo) grupo.push(l);
      else porVeiculo.set(l.veiculoId, [l]);
    }
    return [...porVeiculo.values()].map((grupo) => {
      const v = grupo[0]!;
      const ultimoAprovado = grupo.filter((g) => g.status === 'aprovado').at(-1);
      // flex: a faixa segue o combustível efetivamente abastecido por último
      const combustivel =
        v.combustivelVeiculo === 'flex' || !v.combustivelVeiculo
          ? (ultimoAprovado?.combustivel ?? v.combustivelVeiculo)
          : v.combustivelVeiculo;
      const regra = escolherRegraAbastecimento(regras, { id: v.veiculoId, filialId: v.filialId });
      const faixa = faixaKmL(regra, combustivel);
      return {
        veiculoId: v.veiculoId,
        placa: v.placa,
        filialId: v.filialId,
        combustivel: v.combustivelVeiculo,
        faixa,
        ...calcularConsumo(grupo, faixa),
      };
    });
  }
}
