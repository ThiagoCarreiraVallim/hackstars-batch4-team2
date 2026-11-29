// Mapa unidade → cidade (F02, issue #51): o Prime não informa a cidade da unidade. Cada linha
// `unidade;cidade;uf` vale para todas as filiais com o mesmo código de unidade
// (`codigoUnidade`, de qualquer empresa). Devolve as mudanças para o service auditar.
import { filiais, type Db } from '@frota/db';
import { codigoUnidade, type LinhaUnidade } from '@frota/integrations';
import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DB } from '../core/tokens';
import type { ResultadoAplicacao } from './importacoes.schema';

export interface CidadeAlterada {
  filialId: string;
  de: { cidade: string; uf: string };
  para: { cidade: string; uf: string };
}

export interface ResultadoUnidades extends ResultadoAplicacao {
  alteradas: CidadeAlterada[];
}

export abstract class UnidadesRepositorio {
  abstract aplicarUnidades(linhas: LinhaUnidade[], agora: Date): Promise<ResultadoUnidades>;
}

@Injectable()
export class UnidadesRepositorioDrizzle extends UnidadesRepositorio {
  constructor(@Inject(DB) private readonly db: Db) {
    super();
  }

  aplicarUnidades(linhas: LinhaUnidade[], agora: Date) {
    return this.db.transaction(async (tx) => {
      const r: ResultadoUnidades = { criados: 0, atualizados: 0, avisos: [], alteradas: [] };
      const todas = await tx
        .select({
          id: filiais.id,
          nome: filiais.nome,
          unidadePrime: filiais.unidadePrime,
          cidade: filiais.cidade,
          uf: filiais.uf,
        })
        .from(filiais);
      const porCodigo = new Map<string, typeof todas>();
      for (const f of todas) {
        const codigo = codigoUnidade(f.unidadePrime ?? f.nome);
        if (!codigo) continue;
        porCodigo.set(codigo, [...(porCodigo.get(codigo) ?? []), f]);
      }
      for (const l of linhas) {
        const alvo = porCodigo.get(l.codigo) ?? [];
        if (alvo.length === 0) {
          r.avisos.push(`unidade sem filial: ${l.codigo}`);
          continue;
        }
        for (const f of alvo) {
          if (f.cidade === l.cidade && f.uf === l.uf) continue;
          await tx
            .update(filiais)
            .set({ cidade: l.cidade, uf: l.uf, atualizadoEm: agora })
            .where(eq(filiais.id, f.id));
          r.alteradas.push({
            filialId: f.id,
            de: { cidade: f.cidade, uf: f.uf },
            para: { cidade: l.cidade, uf: l.uf },
          });
          r.atualizados++;
        }
      }
      return r;
    });
  }
}
