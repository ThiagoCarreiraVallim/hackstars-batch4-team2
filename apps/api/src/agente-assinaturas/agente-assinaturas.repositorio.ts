// Resumos agendados (#104): leitura e gravação das assinaturas de cada pessoa e a trava de
// idempotência do envio (`ultimo_envio_em`, reservado com UPDATE condicional).
import { agenteAssinaturas, usuarios, type Db } from '@frota/db';
import type { TipoResumo } from '@frota/domain';
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { DB } from '../core/tokens';

export interface LinhaAssinatura {
  id: string;
  tipo: TipoResumo;
  ativo: boolean;
  horario: string;
  dia: number | null;
  ultimoEnvioEm: Date | null;
}

export interface GravarAssinatura {
  tipo: TipoResumo;
  ativo: boolean;
  horario: string;
  dia: number | null;
}

/** O que falta para o resumo chegar ao WhatsApp da pessoa. */
export interface ContatoWhatsapp {
  telefone: boolean;
  consentimento: boolean;
}

/** Assinatura ativa de quem pode receber agora (usuário ativo, com SIM e telefone). */
export interface AssinaturaParaEnvio extends LinhaAssinatura {
  usuarioId: string;
  /** `usuarios.telefone` (só dígitos, como o Logto guarda). Dado pessoal: nunca em log. */
  telefone: string;
  papeis: string[];
}

export abstract class AgenteAssinaturasRepositorio {
  abstract doUsuario(usuarioId: string): Promise<LinhaAssinatura[]>;
  /** null = usuário inativo ou inexistente. */
  abstract contato(usuarioId: string): Promise<ContatoWhatsapp | null>;
  /** Upsert por (usuário, tipo); não mexe em `ultimo_envio_em`. */
  abstract salvar(usuarioId: string, itens: GravarAssinatura[]): Promise<void>;
  abstract paraEnvio(): Promise<AssinaturaParaEnvio[]>;
  /**
   * Reserva o envio do agendamento: grava `ultimo_envio_em = agora` só se ainda está ativa e
   * nada saiu desde `agendado`. false = outro tick já reservou (ou foi desligada).
   */
  abstract reservarEnvio(id: string, agendado: Date, agora: Date): Promise<boolean>;
  /** O agente falhou: devolve o `ultimo_envio_em` anterior (o próximo tick tenta de novo). */
  abstract desfazerEnvio(id: string, reservadoEm: Date, anterior: Date | null): Promise<void>;
}

const colunas = {
  id: agenteAssinaturas.id,
  tipo: agenteAssinaturas.tipo,
  ativo: agenteAssinaturas.ativo,
  horario: agenteAssinaturas.horario,
  dia: agenteAssinaturas.dia,
  ultimoEnvioEm: agenteAssinaturas.ultimoEnvioEm,
};

@Injectable()
export class AgenteAssinaturasRepositorioDrizzle extends AgenteAssinaturasRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  async doUsuario(usuarioId: string) {
    return this.db
      .select(colunas)
      .from(agenteAssinaturas)
      .where(eq(agenteAssinaturas.usuarioId, usuarioId))
      .orderBy(agenteAssinaturas.tipo);
  }

  async contato(usuarioId: string) {
    const [u] = await this.db
      .select({
        telefone: sql<boolean>`${usuarios.telefone} is not null and ${usuarios.telefone} <> ''`,
        consentimento: sql<boolean>`${usuarios.agenteConsentimentoEm} is not null`,
      })
      .from(usuarios)
      .where(and(eq(usuarios.id, usuarioId), eq(usuarios.ativo, true)));
    return u ?? null;
  }

  async salvar(usuarioId: string, itens: GravarAssinatura[]) {
    if (!itens.length) return;
    await this.db
      .insert(agenteAssinaturas)
      .values(itens.map((i) => ({ ...i, usuarioId })))
      .onConflictDoUpdate({
        target: [agenteAssinaturas.usuarioId, agenteAssinaturas.tipo],
        set: {
          ativo: sql`excluded.ativo`,
          horario: sql`excluded.horario`,
          dia: sql`excluded.dia`,
          atualizadoEm: sql`now()`,
        },
      });
  }

  async paraEnvio() {
    return this.db
      .select({
        ...colunas,
        usuarioId: agenteAssinaturas.usuarioId,
        telefone: sql<string>`${usuarios.telefone}`,
        papeis: usuarios.papeisLogto,
      })
      .from(agenteAssinaturas)
      .innerJoin(usuarios, eq(usuarios.id, agenteAssinaturas.usuarioId))
      .where(
        and(
          eq(agenteAssinaturas.ativo, true),
          eq(usuarios.ativo, true),
          isNotNull(usuarios.agenteConsentimentoEm),
          isNotNull(usuarios.telefone),
        ),
      );
  }

  async reservarEnvio(id: string, agendado: Date, agora: Date) {
    const linhas = await this.db
      .update(agenteAssinaturas)
      .set({ ultimoEnvioEm: agora })
      .where(
        and(
          eq(agenteAssinaturas.id, id),
          eq(agenteAssinaturas.ativo, true),
          or(
            isNull(agenteAssinaturas.ultimoEnvioEm),
            lt(agenteAssinaturas.ultimoEnvioEm, agendado),
          ),
        ),
      )
      .returning({ id: agenteAssinaturas.id });
    return linhas.length > 0;
  }

  async desfazerEnvio(id: string, reservadoEm: Date, anterior: Date | null) {
    await this.db
      .update(agenteAssinaturas)
      .set({ ultimoEnvioEm: anterior })
      .where(and(eq(agenteAssinaturas.id, id), eq(agenteAssinaturas.ultimoEnvioEm, reservadoEm)));
  }
}
