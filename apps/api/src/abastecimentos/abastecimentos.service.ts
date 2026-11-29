import { restringir } from '@frota/auth';
import { calcularConsumo, escolherRegraAbastecimento, faixaKmL } from '@frota/domain';
import { Injectable } from '@nestjs/common';
import type { Escopo } from '../auth/escopo';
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

  /** `escopo` = área da sessão (C4), aplicada pelo veículo; fora dela, lista vazia. */
  async listar(
    filtros: FiltrosAbastecimentos,
    escopo: Escopo = {},
  ): Promise<AbastecimentoResposta[]> {
    const area = restringir(filtros, escopo);
    if (area.vazio) return [];
    return this.repo.listar(filtros, area);
  }

  /** Consumo km/l por veículo no período, com a faixa da regra que vale para ele (F14). */
  async consumo(filtros: FiltrosConsumo, escopo: Escopo = {}): Promise<ConsumoResposta[]> {
    const area = restringir(filtros, escopo);
    if (area.vazio) return [];
    const [linhas, regras] = await Promise.all([
      this.repo.paraConsumo(filtros, area),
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
