import { contratos, filiais, subunidades, tanquesModelo, veiculos, type Db } from '@frota/db';
import type { ContratoTipo } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, ilike, or, sql, type SQL } from 'drizzle-orm';
import type { Restricao } from '@frota/auth';
import { SEM_RESTRICAO, condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  AtualizarVeiculo,
  CriarVeiculo,
  FiltrosVeiculos,
  VeiculoResposta,
} from './veiculos.schema';

/**
 * Acesso a dados de veículos. O service depende desta classe abstrata (token de DI);
 * a implementação Drizzle fica abaixo e, nos testes, entra um repositório em memória.
 */
export abstract class VeiculosRepositorio {
  /** `area` = restrição C4 já resolvida (restringir); padrão sem restrição. */
  abstract listar(filtros: FiltrosVeiculos, area?: Restricao): Promise<VeiculoResposta[]>;
  abstract porId(id: string): Promise<VeiculoResposta | null>;
  abstract porPlaca(placa: string): Promise<VeiculoResposta | null>;
  abstract criar(dados: CriarVeiculo, agora: Date): Promise<VeiculoResposta>;
  abstract atualizar(
    id: string,
    dados: AtualizarVeiculo,
    agora: Date,
  ): Promise<VeiculoResposta | null>;
}

type Linha = {
  v: typeof veiculos.$inferSelect;
  tanque: number | null;
  contrato: ContratoTipo | null;
  unidade?: string | null;
  subunidade?: string | null;
};

export function paraResposta({ v, tanque, contrato, unidade, subunidade }: Linha): VeiculoResposta {
  return {
    id: v.id,
    placa: v.placa,
    marca: v.marca,
    modelo: v.modelo,
    ano: v.ano,
    empresaId: v.empresaId,
    filialId: v.filialId,
    departamentoId: v.departamentoId,
    centroCustoId: v.centroCustoId,
    condutorId: v.condutorId,
    uso: v.uso,
    tipo: v.tipo,
    situacao: v.situacao,
    kmAtual: v.kmAtual,
    combustivel: v.combustivel,
    capacidadeTanqueL: v.capacidadeTanqueL ?? tanque ?? null,
    renavam: v.renavam,
    chassi: v.chassi,
    contrato,
    cartao: v.cartaoFinal
      ? { final: v.cartaoFinal, status: v.cartaoStatus, motivo: v.cartaoMotivo }
      : null,
    prime:
      v.codigoPrime === null
        ? null
        : {
            codigo: v.codigoPrime,
            unidade: unidade ?? null,
            subunidade: subunidade ?? null,
            vinculo: v.vinculoPrime,
            tipo: v.tipoPrime,
            prefixo: v.prefixo,
            saldoContratado: v.saldoContratado,
            saldoRestante: v.saldoRestante,
            atualizadoEm: v.primeAtualizadoEm,
          },
    exigirDocumentacao: v.exigirDocumentacao,
    origemDado: v.origemDado,
    simulado: v.simulado,
    criadoEm: v.criadoEm,
    atualizadoEm: v.atualizadoEm,
  };
}

/**
 * Tipo do contrato vigente (o mais recente). Desempate pelo `criado_em`: a correção no Cadastro
 * grava um contrato novo com o mesmo `inicio` (data) do anterior.
 */
const contratoVigente = () => sql<ContratoTipo | null>`(
  select ${contratos.tipo} from ${contratos}
  where ${contratos.veiculoId} = ${veiculos.id}
  order by ${contratos.inicio} desc, ${contratos.criadoEm} desc limit 1)`;

@Injectable()
export class VeiculosRepositorioDrizzle extends VeiculosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  /** veículo + tanque do modelo + tipo do contrato mais recente, numa consulta só. */
  private consulta(onde?: SQL) {
    return this.db
      .select({
        v: veiculos,
        tanque: tanquesModelo.capacidadeL,
        contrato: contratoVigente(),
        unidade: filiais.unidadePrime,
        subunidade: subunidades.nome,
      })
      .from(veiculos)
      .leftJoin(
        tanquesModelo,
        and(eq(tanquesModelo.marca, veiculos.marca), eq(tanquesModelo.modelo, veiculos.modelo)),
      )
      .leftJoin(filiais, eq(filiais.id, veiculos.filialId))
      .leftJoin(subunidades, eq(subunidades.id, veiculos.centroCustoId))
      .where(onde);
  }

  async listar(f: FiltrosVeiculos, area: Restricao = SEM_RESTRICAO) {
    const busca = f.busca && `%${f.busca}%`;
    const onde = and(
      condicaoDeArea(area, {
        empresaId: veiculos.empresaId,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
      }),
      f.empresaId ? eq(veiculos.empresaId, f.empresaId) : undefined,
      f.filialId ? eq(veiculos.filialId, f.filialId) : undefined,
      f.centroCustoId ? eq(veiculos.centroCustoId, f.centroCustoId) : undefined,
      f.uso ? eq(veiculos.uso, f.uso) : undefined,
      f.departamentoId ? eq(veiculos.departamentoId, f.departamentoId) : undefined,
      f.condutorId ? eq(veiculos.condutorId, f.condutorId) : undefined,
      f.situacao ? eq(veiculos.situacao, f.situacao) : undefined,
      f.contrato ? sql`${contratoVigente()} = ${f.contrato}` : undefined,
      busca
        ? or(
            ilike(veiculos.placa, `%${f.busca!.replace(/[\s-]/g, '')}%`),
            ilike(veiculos.marca, busca),
            ilike(veiculos.modelo, busca),
          )
        : undefined,
    );
    const linhas = await this.consulta(onde)
      .orderBy(asc(veiculos.placa))
      .limit(f.limite)
      .offset(f.offset);
    return linhas.map(paraResposta);
  }

  async porId(id: string) {
    const [linha] = await this.consulta(eq(veiculos.id, id));
    return linha ? paraResposta(linha) : null;
  }

  async porPlaca(placa: string) {
    const [linha] = await this.consulta(eq(veiculos.placa, placa));
    return linha ? paraResposta(linha) : null;
  }

  async criar({ contrato, ...dados }: CriarVeiculo, agora: Date) {
    const id = await this.db.transaction(async (tx) => {
      const [novo] = await tx
        .insert(veiculos)
        .values({ ...dados, criadoEm: agora, atualizadoEm: agora })
        .returning({ id: veiculos.id });
      await tx.insert(contratos).values({ veiculoId: novo!.id, tipo: contrato, inicio: agora });
      return novo!.id;
    });
    return (await this.porId(id))!;
  }

  async atualizar(id: string, dados: AtualizarVeiculo, agora: Date) {
    const [alterado] = await this.db
      .update(veiculos)
      .set({
        ...dados,
        ...(dados.cartaoStatus !== undefined && { cartaoAtualizadoEm: agora }),
        atualizadoEm: agora,
      })
      .where(eq(veiculos.id, id))
      .returning({ id: veiculos.id });
    return alterado ? this.porId(id) : null;
  }
}
