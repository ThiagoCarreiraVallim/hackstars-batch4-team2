import { abastecimentos, postos, precosPostos, type Db } from '@frota/db';
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { FiltrosPostos, PostoResposta, PrecoAtual } from './postos.schema';

export abstract class PostosRepositorio {
  abstract listar(filtros: FiltrosPostos): Promise<PostoResposta[]>;
  abstract porId(id: string): Promise<PostoResposta | null>;
}

/** Último preço por produto: a linha mais recente de cada (posto, produto). */
export function ultimosPrecos(
  linhas: (PrecoAtual & { postoId: string })[],
): Map<string, PrecoAtual[]> {
  const porPosto = new Map<string, Map<string, PrecoAtual>>();
  for (const l of linhas) {
    const doPosto = porPosto.get(l.postoId) ?? new Map<string, PrecoAtual>();
    const atual = doPosto.get(l.produto);
    if (!atual || atual.atualizadoEm < l.atualizadoEm) {
      doPosto.set(l.produto, { produto: l.produto, preco: l.preco, atualizadoEm: l.atualizadoEm });
    }
    porPosto.set(l.postoId, doPosto);
  }
  return new Map(
    [...porPosto].map(([id, m]) => [
      id,
      [...m.values()].sort((a, b) => a.produto.localeCompare(b.produto)),
    ]),
  );
}

@Injectable()
export class PostosRepositorioDrizzle extends PostosRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  private async montar(
    onde: ReturnType<typeof and>,
    f: Pick<FiltrosPostos, 'limite' | 'offset' | 'produto'>,
  ) {
    const contagem = sql<number>`(select count(*)::int from ${abastecimentos}
      where ${abastecimentos.postoId} = ${postos.id})`;
    const linhas = await this.db
      .select({ p: postos, abastecimentos: contagem })
      .from(postos)
      .where(onde)
      .orderBy(asc(postos.cidade), asc(postos.nome))
      .limit(f.limite)
      .offset(f.offset);
    const ids = linhas.map((l) => l.p.id);
    const precos = ids.length
      ? await this.db
          .select({
            postoId: precosPostos.postoId,
            produto: precosPostos.produto,
            preco: precosPostos.preco,
            atualizadoEm: precosPostos.atualizadoEm,
          })
          .from(precosPostos)
          .where(inArray(precosPostos.postoId, ids))
          .orderBy(desc(precosPostos.atualizadoEm))
      : [];
    const ultimos = ultimosPrecos(precos);
    const saida = linhas.map(({ p, abastecimentos: n }): PostoResposta => ({
      id: p.id,
      cnpj: p.cnpj,
      nome: p.nome,
      razaoSocial: p.razaoSocial,
      endereco: p.endereco,
      bairro: p.bairro,
      cidade: p.cidade,
      uf: p.uf,
      telefone: p.telefone,
      latitude: p.latitude,
      longitude: p.longitude,
      horarioFuncionamento: p.horarioFuncionamento,
      situacaoRede: p.situacaoRede,
      precos: ultimos.get(p.id) ?? [],
      abastecimentos: n,
      origemDado: p.origemDado,
      simulado: p.simulado,
    }));
    return ordenarPorPreco(saida, f.produto);
  }

  async listar(f: FiltrosPostos) {
    const busca = f.busca && `%${f.busca}%`;
    return this.montar(
      and(
        f.cidade ? ilike(postos.cidade, `%${f.cidade}%`) : undefined,
        busca
          ? or(
              ilike(postos.nome, busca),
              ilike(postos.razaoSocial, busca),
              ilike(postos.cnpj, `%${f.busca!.replace(/\D/g, '') || f.busca}%`),
            )
          : undefined,
        f.produto
          ? inArray(
              postos.id,
              this.db
                .select({ id: precosPostos.postoId })
                .from(precosPostos)
                .where(eq(precosPostos.produto, f.produto)),
            )
          : undefined,
      ),
      f,
    );
  }

  async porId(id: string) {
    const [p] = await this.montar(eq(postos.id, id), { limite: 1, offset: 0 });
    return p ?? null;
  }
}

/** Com produto: mais barato primeiro (quem não vende o produto vai para o fim). */
export function ordenarPorPreco(
  lista: PostoResposta[],
  produto?: PostoResposta['precos'][number]['produto'],
) {
  if (!produto) return lista;
  const preco = (p: PostoResposta) =>
    p.precos.find((x) => x.produto === produto)?.preco ?? Number.POSITIVE_INFINITY;
  return [...lista].sort((a, b) => preco(a) - preco(b));
}
