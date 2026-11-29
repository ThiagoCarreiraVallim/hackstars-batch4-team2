import {
  abastecimentos,
  condutores,
  postos,
  regrasAbastecimento,
  veiculos,
  type Db,
} from '@frota/db';
import type { Combustivel, RegraAbastecimentoBase } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, lt } from 'drizzle-orm';
import type { Restricao } from '@frota/auth';
import { fimDiaMt, inicioDiaMt } from '../comum/consulta';
import { SEM_RESTRICAO, condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  AbastecimentoResposta,
  FiltrosAbastecimentos,
  FiltrosConsumo,
} from './abastecimentos.schema';

export interface LinhaConsumo {
  veiculoId: string;
  placa: string;
  filialId: string;
  combustivelVeiculo: Combustivel | null;
  ocorridoEm: Date;
  litros: number;
  valor: number;
  km: number | null;
  status: 'aprovado' | 'recusado';
  combustivel: Combustivel;
}

export abstract class AbastecimentosRepositorio {
  /** `area` = restrição C4 já resolvida, aplicada pelo veículo (filial e departamento). */
  abstract listar(
    filtros: FiltrosAbastecimentos,
    area?: Restricao,
  ): Promise<AbastecimentoResposta[]>;
  /** Transações do período (aprovadas e recusadas), em ordem por veículo e data. */
  abstract paraConsumo(filtros: FiltrosConsumo, area?: Restricao): Promise<LinhaConsumo[]>;
  abstract regrasAtivas(): Promise<RegraAbastecimentoBase[]>;
}

function periodo(f: { desde?: Date; ate?: Date }) {
  return and(
    f.desde ? gte(abastecimentos.ocorridoEm, inicioDiaMt(f.desde)) : undefined,
    f.ate ? lt(abastecimentos.ocorridoEm, fimDiaMt(f.ate)) : undefined,
  );
}

function escopo(
  f: { veiculoId?: string; filialId?: string; empresaId?: string },
  area: Restricao = SEM_RESTRICAO,
) {
  return and(
    condicaoDeArea(area, {
      empresaId: veiculos.empresaId,
      filialId: veiculos.filialId,
      departamentoId: veiculos.departamentoId,
    }),
    f.veiculoId ? eq(abastecimentos.veiculoId, f.veiculoId) : undefined,
    f.filialId ? eq(veiculos.filialId, f.filialId) : undefined,
    f.empresaId ? eq(veiculos.empresaId, f.empresaId) : undefined,
  );
}

@Injectable()
export class AbastecimentosRepositorioDrizzle extends AbastecimentosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async listar(f: FiltrosAbastecimentos, area: Restricao = SEM_RESTRICAO) {
    const linhas = await this.db
      .select({
        a: abastecimentos,
        placa: veiculos.placa,
        filialId: veiculos.filialId,
        condutor: condutores.nome,
        postoCnpj: postos.cnpj,
      })
      .from(abastecimentos)
      .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
      .leftJoin(condutores, eq(condutores.id, abastecimentos.condutorId))
      .leftJoin(postos, eq(postos.id, abastecimentos.postoId))
      .where(
        and(
          escopo(f, area),
          periodo(f),
          f.condutorId ? eq(abastecimentos.condutorId, f.condutorId) : undefined,
          f.status ? eq(abastecimentos.status, f.status) : undefined,
          f.codigoBloqueio ? eq(abastecimentos.codigoBloqueio, f.codigoBloqueio) : undefined,
          f.postoId ? eq(abastecimentos.postoId, f.postoId) : undefined,
          f.combustivel ? eq(abastecimentos.combustivel, f.combustivel) : undefined,
          f.origem ? eq(abastecimentos.origem, f.origem) : undefined,
        ),
      )
      .orderBy(desc(abastecimentos.ocorridoEm))
      .limit(f.limite)
      .offset(f.offset);
    return linhas.map(({ a, placa, filialId, condutor, postoCnpj }): AbastecimentoResposta => ({
      id: a.id,
      veiculoId: a.veiculoId,
      placa,
      filialId,
      condutorId: a.condutorId,
      condutor,
      ocorridoEm: a.ocorridoEm,
      posto: a.posto,
      postoId: a.postoId,
      postoCnpj,
      cidade: a.cidade,
      litros: a.litros,
      valor: a.valor,
      precoLitro: a.precoLitro,
      km: a.km,
      kmAnterior: a.kmAnterior,
      combustivel: a.combustivel,
      produtoPrime: a.produtoPrime,
      status: a.status,
      motivoRecusa: a.motivoRecusa,
      codigoBloqueio: a.codigoBloqueio,
      mensagemPrime: a.mensagemPrime,
      tipoVendaPrime: a.tipoVendaPrime,
      kmPorLitroPrime: a.kmPorLitroPrime,
      emissaoCo2Kg: a.emissaoCo2Kg,
      cartaoFinal: a.cartaoFinal,
      origem: a.origem,
      origemDado: a.origemDado,
      simulado: a.simulado,
    }));
  }

  paraConsumo(f: FiltrosConsumo, area: Restricao = SEM_RESTRICAO): Promise<LinhaConsumo[]> {
    return this.db
      .select({
        veiculoId: abastecimentos.veiculoId,
        placa: veiculos.placa,
        filialId: veiculos.filialId,
        combustivelVeiculo: veiculos.combustivel,
        ocorridoEm: abastecimentos.ocorridoEm,
        litros: abastecimentos.litros,
        valor: abastecimentos.valor,
        km: abastecimentos.km,
        status: abastecimentos.status,
        combustivel: abastecimentos.combustivel,
      })
      .from(abastecimentos)
      .innerJoin(veiculos, eq(veiculos.id, abastecimentos.veiculoId))
      .where(and(escopo(f, area), periodo(f)))
      .orderBy(asc(veiculos.placa), asc(abastecimentos.ocorridoEm));
  }

  async regrasAtivas() {
    return this.db
      .select({
        escopo: regrasAbastecimento.escopo,
        filialId: regrasAbastecimento.filialId,
        veiculoId: regrasAbastecimento.veiculoId,
        ativo: regrasAbastecimento.ativo,
        versao: regrasAbastecimento.versao,
        faixasKmL: regrasAbastecimento.faixasKmL,
      })
      .from(regrasAbastecimento)
      .where(eq(regrasAbastecimento.ativo, true));
  }
}
