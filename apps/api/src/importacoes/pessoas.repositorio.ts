// Gravação da base de pessoas do cliente (F02, issue #51). As linhas já chegam
// pseudonimizadas de @frota/integrations (nome, telefone e CNH fictícios; CPF nunca chega).
// Casa a pessoa por `chave_anonima` (a mesma do importar:prime) e a unidade pela filial da
// empresa com o mesmo código de unidade. Nunca cria login (`usuarios`) nem inativa quem
// sumiu da base. Avisos sem dado pessoal.
import { condutores, departamentos, empresas, filiais, telefonesPessoa, type Db } from '@frota/db';
import { codigoUnidade, type LinhaPessoa } from '@frota/integrations';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, notInArray, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { ResultadoAplicacao } from './importacoes.schema';

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

export const CIDADE_NAO_INFORMADA = 'Não informada';

export abstract class PessoasRepositorio {
  /** Código da empresa (`empresas.codigo`) pelo id; null = não existe. */
  abstract codigoEmpresa(empresaId: string): Promise<string | null>;
  abstract aplicarBasePessoas(
    linhas: LinhaPessoa[],
    empresaId: string,
    agora: Date,
  ): Promise<ResultadoAplicacao>;
}

const NOMES_DEPARTAMENTO: Record<string, string> = {
  servicos: 'Serviços',
  pecas: 'Peças',
  administrativo: 'Administrativo',
  consorcio: 'Consórcio',
};
const nomeDepartamento = (codigo: string) =>
  NOMES_DEPARTAMENTO[codigo] ?? codigo.charAt(0).toUpperCase() + codigo.slice(1);

@Injectable()
export class PessoasRepositorioDrizzle extends PessoasRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async codigoEmpresa(empresaId: string) {
    const [e] = await this.db
      .select({ codigo: empresas.codigo })
      .from(empresas)
      .where(eq(empresas.id, empresaId));
    return e?.codigo ?? null;
  }

  aplicarBasePessoas(linhas: LinhaPessoa[], empresaId: string, agora: Date) {
    return this.db.transaction(async (tx) => {
      const r: ResultadoAplicacao = { criados: 0, atualizados: 0, avisos: [] };
      const filialDe = await this.mapaFiliais(tx, empresaId, agora);
      const deptos = new Map<string, string>();
      const departamentoId = async (codigo: NonNullable<LinhaPessoa['departamento']>) => {
        if (deptos.has(codigo)) return deptos.get(codigo)!;
        await tx
          .insert(departamentos)
          .values({ codigo, nome: nomeDepartamento(codigo) })
          .onConflictDoNothing();
        const [d] = await tx
          .select({ id: departamentos.id })
          .from(departamentos)
          .where(eq(departamentos.codigo, codigo));
        deptos.set(codigo, d!.id);
        return d!.id;
      };
      const vistas = new Set<string>();
      let telefonesOcupados = 0;

      for (const l of linhas) {
        vistas.add(l.chaveAnonima);
        const filialId = await filialDe(l.unidade);
        const campos = {
          cargo: l.cargo,
          departamentoId: l.departamento ? await departamentoId(l.departamento) : null,
          filialId,
          cnhCategoria: l.cnhCategoria,
          cnhValidade: l.cnhValidade,
          ativo: l.ativo,
          atualizadoEm: agora,
        };
        const [existente] = await tx
          .select({ id: condutores.id })
          .from(condutores)
          .where(eq(condutores.chaveAnonima, l.chaveAnonima));
        let id: string;
        if (existente) {
          await tx.update(condutores).set(campos).where(eq(condutores.id, existente.id));
          id = existente.id;
          r.atualizados++;
        } else {
          const [novo] = await tx
            .insert(condutores)
            .values({
              ...campos,
              nome: l.nome,
              cnh: l.cnh,
              empresaId,
              chaveAnonima: l.chaveAnonima,
              simulado: false,
              criadoEm: agora,
            })
            .returning({ id: condutores.id });
          id = novo!.id;
          r.criados++;
        }
        if (l.telefone) {
          // o trigger de condutores.telefone mantém o principal em telefones_pessoa
          if (await telefoneLivre(tx, l.telefone, id)) {
            await tx.update(condutores).set({ telefone: l.telefone }).where(eq(condutores.id, id));
          } else telefonesOcupados++;
        }
      }

      if (telefonesOcupados > 0) {
        r.avisos.push(
          `${telefonesOcupados} celular(es) fictício(s) já pertencem a outra pessoa; telefone não gravado.`,
        );
      }
      const [fora] = await tx
        .select({ total: sql<number>`cast(count(*) as int)` })
        .from(condutores)
        .where(
          and(
            eq(condutores.empresaId, empresaId),
            isNotNull(condutores.chaveAnonima),
            vistas.size > 0 ? notInArray(condutores.chaveAnonima, [...vistas]) : undefined,
          ),
        );
      if (fora && fora.total > 0) {
        r.avisos.push(
          `${fora.total} pessoa(s) da empresa não estão na base; não foram inativadas.`,
        );
      }
      return r;
    });
  }

  /** Filial da empresa pelo texto da unidade ou pelo mesmo código; sem filial, cria. */
  private async mapaFiliais(tx: Tx, empresaId: string, agora: Date) {
    const existentes = await tx
      .select({ id: filiais.id, unidadePrime: filiais.unidadePrime, nome: filiais.nome })
      .from(filiais)
      .where(eq(filiais.empresaId, empresaId));
    const porTexto = new Map<string, string>();
    const porCodigo = new Map<string, string>();
    for (const f of existentes) {
      const unidade = f.unidadePrime ?? f.nome;
      porTexto.set(unidade, f.id);
      const codigo = codigoUnidade(unidade);
      if (codigo && !porCodigo.has(codigo)) porCodigo.set(codigo, f.id);
    }
    return async (unidade: string) => {
      const codigo = codigoUnidade(unidade);
      const achada = porTexto.get(unidade) ?? porCodigo.get(codigo);
      if (achada) return achada;
      const [nova] = await tx
        .insert(filiais)
        .values({
          empresaId,
          nome: unidade,
          unidadePrime: unidade,
          cidade: CIDADE_NAO_INFORMADA,
          simulado: false,
          criadoEm: agora,
          atualizadoEm: agora,
        })
        .returning({ id: filiais.id });
      porTexto.set(unidade, nova!.id);
      porCodigo.set(codigo, nova!.id);
      return nova!.id;
    };
  }
}

/** Telefone fictício livre (o trigger recusa número de outra pessoa). Mesma regra do Prime. */
async function telefoneLivre(tx: Tx, telefone: string, condutorId: string) {
  const [dono] = await tx
    .select({ condutorId: telefonesPessoa.condutorId })
    .from(telefonesPessoa)
    .where(eq(telefonesPessoa.telefone, `+${telefone}`));
  const [outro] = await tx
    .select({ id: condutores.id })
    .from(condutores)
    .where(eq(condutores.telefone, telefone));
  return (!dono || dono.condutorId === condutorId) && (!outro || outro.id === condutorId);
}
