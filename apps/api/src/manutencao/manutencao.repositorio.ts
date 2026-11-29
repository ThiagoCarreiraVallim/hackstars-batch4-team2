import type { Restricao } from '@frota/auth';
import {
  chamados,
  manutencoes,
  ordensServico,
  revisoesProgramadas,
  usuarios,
  veiculos,
  type Db,
} from '@frota/db';
import { diaCodigoOs, gerarCodigoOs, proximoSequencialOs } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, ilike, like, lt, lte, or, type SQL } from 'drizzle-orm';
import { fimDiaMt, inicioDiaMt } from '../comum/consulta';
import { SEM_RESTRICAO, condicaoDeArea } from '../comum/escopo-sql';
import { DB } from '../core/tokens';
import type {
  AtualizarManutencao,
  AtualizarOrdem,
  AtualizarRevisao,
  CriarManutencao,
  CriarOrdem,
  CriarRevisao,
  FiltrosManutencoes,
  FiltrosOrdens,
  FiltrosRevisoes,
  ManutencaoLinha,
  OrdemLinha,
  RevisaoLinha,
} from './manutencao.schema';

export abstract class ManutencaoRepositorio {
  abstract veiculo(
    id: string,
  ): Promise<{ id: string; filialId: string; departamentoId: string | null } | null>;

  /** `area` = restrição C4 já resolvida (filial da OS e setor do veículo). */
  abstract ordens(filtros: FiltrosOrdens, area?: Restricao): Promise<OrdemLinha[]>;
  abstract ordemPorId(id: string): Promise<OrdemLinha | null>;
  /** Gera o código OS-AAAAMMDD-NNNN do dia (fuso de Cuiabá). */
  abstract criarOrdem(dados: CriarOrdem, criadoPor: string, agora: Date): Promise<OrdemLinha>;
  abstract atualizarOrdem(
    id: string,
    dados: AtualizarOrdem,
    agora: Date,
  ): Promise<OrdemLinha | null>;

  abstract manutencoes(filtros: FiltrosManutencoes): Promise<ManutencaoLinha[]>;
  abstract manutencaoPorId(id: string): Promise<ManutencaoLinha | null>;
  /** Com `revisaoProgramadaId`, marca a revisão como realizada na mesma transação. */
  abstract criarManutencao(dados: CriarManutencao, agora: Date): Promise<ManutencaoLinha>;
  abstract atualizarManutencao(
    id: string,
    dados: AtualizarManutencao,
    agora: Date,
  ): Promise<ManutencaoLinha | null>;

  /** Sem paginação: o service filtra por vencimento (data ou km) e pagina. */
  abstract revisoes(filtros: Omit<FiltrosRevisoes, 'limite' | 'offset'>): Promise<RevisaoLinha[]>;
  abstract revisaoPorId(id: string): Promise<RevisaoLinha | null>;
  abstract criarRevisao(dados: CriarRevisao, agora: Date): Promise<RevisaoLinha>;
  abstract atualizarRevisao(
    id: string,
    dados: AtualizarRevisao,
    agora: Date,
  ): Promise<RevisaoLinha | null>;
}

const UNICO_VIOLADO = '23505';
const ehUnicoViolado = (e: unknown) =>
  (e as { code?: string })?.code === UNICO_VIOLADO ||
  (e as { cause?: { code?: string } })?.cause?.code === UNICO_VIOLADO;

@Injectable()
export class ManutencaoRepositorioDrizzle extends ManutencaoRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async veiculo(id: string) {
    const [v] = await this.db
      .select({
        id: veiculos.id,
        filialId: veiculos.filialId,
        departamentoId: veiculos.departamentoId,
      })
      .from(veiculos)
      .where(eq(veiculos.id, id));
    return v ?? null;
  }

  // --- ordens de serviço ---------------------------------------------------------------

  private async consultaOrdens(onde: SQL | undefined, limite = 1000, offset = 0) {
    const linhas = await this.db
      .select({
        o: ordensServico,
        placa: veiculos.placa,
        departamentoId: veiculos.departamentoId,
        chamadoProtocolo: chamados.protocolo,
        criadoPorNome: usuarios.nome,
      })
      .from(ordensServico)
      .leftJoin(veiculos, eq(veiculos.id, ordensServico.veiculoId))
      .leftJoin(chamados, eq(chamados.id, ordensServico.chamadoId))
      .leftJoin(usuarios, eq(usuarios.logtoId, ordensServico.criadoPor))
      .where(onde)
      .orderBy(desc(ordensServico.abertaEm))
      .limit(limite)
      .offset(offset);
    return linhas.map(({ o, ...extras }): OrdemLinha => ({ ...o, ...extras }));
  }

  ordens(f: FiltrosOrdens, area: Restricao = SEM_RESTRICAO) {
    const busca = f.busca && `%${f.busca}%`;
    return this.consultaOrdens(
      and(
        condicaoDeArea(area, {
          filialId: ordensServico.filialId,
          departamentoId: veiculos.departamentoId,
        }),
        f.veiculoId ? eq(ordensServico.veiculoId, f.veiculoId) : undefined,
        f.filialId ? eq(ordensServico.filialId, f.filialId) : undefined,
        f.situacao ? eq(ordensServico.situacao, f.situacao) : undefined,
        f.tipo ? eq(ordensServico.tipo, f.tipo) : undefined,
        f.prioridade ? eq(ordensServico.prioridade, f.prioridade) : undefined,
        f.desde ? gte(ordensServico.abertaEm, inicioDiaMt(f.desde)) : undefined,
        f.ate ? lt(ordensServico.abertaEm, fimDiaMt(f.ate)) : undefined,
        busca
          ? or(ilike(ordensServico.codigo, busca), ilike(ordensServico.titulo, busca))
          : undefined,
      ),
      f.limite,
      f.offset,
    );
  }

  async ordemPorId(id: string) {
    const [o] = await this.consultaOrdens(eq(ordensServico.id, id), 1);
    return o ?? null;
  }

  async criarOrdem(dados: CriarOrdem, criadoPor: string, agora: Date) {
    // sequencial do dia: lê o maior código e tenta; corrida com outra gravação = tenta de novo
    for (let tentativa = 0; ; tentativa++) {
      const [ultimo] = await this.db
        .select({ codigo: ordensServico.codigo })
        .from(ordensServico)
        .where(like(ordensServico.codigo, `OS-${diaCodigoOs(agora)}-%`))
        .orderBy(desc(ordensServico.codigo))
        .limit(1);
      const codigo = gerarCodigoOs(agora, proximoSequencialOs(ultimo?.codigo ?? null));
      try {
        const [nova] = await this.db
          .insert(ordensServico)
          .values({
            ...dados,
            codigo,
            criadoPor,
            abertaEm: agora,
            criadoEm: agora,
            atualizadoEm: agora,
          })
          .returning({ id: ordensServico.id });
        return (await this.ordemPorId(nova!.id))!;
      } catch (e) {
        if (!ehUnicoViolado(e) || tentativa >= 4) throw e;
      }
    }
  }

  async atualizarOrdem(id: string, dados: AtualizarOrdem, agora: Date) {
    const [alterada] = await this.db
      .update(ordensServico)
      .set({ ...dados, atualizadoEm: agora })
      .where(eq(ordensServico.id, id))
      .returning({ id: ordensServico.id });
    return alterada ? this.ordemPorId(id) : null;
  }

  // --- manutenções ---------------------------------------------------------------------

  private async consultaManutencoes(onde: SQL | undefined, limite = 1000, offset = 0) {
    const linhas = await this.db
      .select({ m: manutencoes, placa: veiculos.placa })
      .from(manutencoes)
      .innerJoin(veiculos, eq(veiculos.id, manutencoes.veiculoId))
      .where(onde)
      .orderBy(desc(manutencoes.data), desc(manutencoes.criadoEm))
      .limit(limite)
      .offset(offset);
    return linhas.map(({ m, placa }): ManutencaoLinha => ({ ...m, custo: Number(m.custo), placa }));
  }

  manutencoes(f: FiltrosManutencoes) {
    return this.consultaManutencoes(
      and(
        f.veiculoId ? eq(manutencoes.veiculoId, f.veiculoId) : undefined,
        f.ordemServicoId ? eq(manutencoes.ordemServicoId, f.ordemServicoId) : undefined,
        f.tipo ? eq(manutencoes.tipo, f.tipo) : undefined,
        f.desde ? gte(manutencoes.data, f.desde) : undefined,
        f.ate ? lte(manutencoes.data, f.ate) : undefined,
      ),
      f.limite,
      f.offset,
    );
  }

  async manutencaoPorId(id: string) {
    const [m] = await this.consultaManutencoes(eq(manutencoes.id, id), 1);
    return m ?? null;
  }

  async criarManutencao({ revisaoProgramadaId, custo, ...dados }: CriarManutencao, agora: Date) {
    const id = await this.db.transaction(async (tx) => {
      const [nova] = await tx
        .insert(manutencoes)
        .values({ ...dados, custo: String(custo), criadoEm: agora, atualizadoEm: agora })
        .returning({ id: manutencoes.id });
      if (revisaoProgramadaId) {
        await tx
          .update(revisoesProgramadas)
          .set({ realizada: true, manutencaoId: nova!.id, atualizadoEm: agora })
          .where(eq(revisoesProgramadas.id, revisaoProgramadaId));
      }
      return nova!.id;
    });
    return (await this.manutencaoPorId(id))!;
  }

  async atualizarManutencao(id: string, { custo, ...dados }: AtualizarManutencao, agora: Date) {
    const [alterada] = await this.db
      .update(manutencoes)
      .set({ ...dados, ...(custo !== undefined && { custo: String(custo) }), atualizadoEm: agora })
      .where(eq(manutencoes.id, id))
      .returning({ id: manutencoes.id });
    return alterada ? this.manutencaoPorId(id) : null;
  }

  // --- revisões programadas ------------------------------------------------------------

  private async consultaRevisoes(onde: SQL | undefined) {
    const linhas = await this.db
      .select({
        r: revisoesProgramadas,
        placa: veiculos.placa,
        kmAtual: veiculos.kmAtual,
        filialId: veiculos.filialId,
      })
      .from(revisoesProgramadas)
      .innerJoin(veiculos, eq(veiculos.id, revisoesProgramadas.veiculoId))
      .where(onde)
      .orderBy(asc(revisoesProgramadas.dataPrevista), asc(revisoesProgramadas.kmPrevisto));
    return linhas.map(({ r, placa, kmAtual, filialId }): RevisaoLinha => ({
      ...r,
      placa,
      kmAtual,
      filialId,
    }));
  }

  revisoes(f: Omit<FiltrosRevisoes, 'limite' | 'offset'>) {
    return this.consultaRevisoes(
      and(
        f.veiculoId ? eq(revisoesProgramadas.veiculoId, f.veiculoId) : undefined,
        f.filialId ? eq(veiculos.filialId, f.filialId) : undefined,
        f.realizada !== undefined ? eq(revisoesProgramadas.realizada, f.realizada) : undefined,
      ),
    );
  }

  async revisaoPorId(id: string) {
    const [r] = await this.consultaRevisoes(eq(revisoesProgramadas.id, id));
    return r ?? null;
  }

  async criarRevisao(dados: CriarRevisao, agora: Date) {
    const [nova] = await this.db
      .insert(revisoesProgramadas)
      .values({ ...dados, criadoEm: agora, atualizadoEm: agora })
      .returning({ id: revisoesProgramadas.id });
    return (await this.revisaoPorId(nova!.id))!;
  }

  async atualizarRevisao(id: string, dados: AtualizarRevisao, agora: Date) {
    const [alterada] = await this.db
      .update(revisoesProgramadas)
      .set({ ...dados, atualizadoEm: agora })
      .where(eq(revisoesProgramadas.id, id))
      .returning({ id: revisoesProgramadas.id });
    return alterada ? this.revisaoPorId(id) : null;
  }
}
