import {
  PESOS_NOTA_PADRAO,
  calcularNotaFrota,
  somarEntradasNota,
  type EntradaNota,
  type NotaFrota,
} from '@frota/domain';
import { Injectable } from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import type { Autenticado } from '../auth/usuario-atual';
import { checklistsPorVeiculo, inicioLeituraEntregas, somarChecklists } from '../metas/indicadores';
import { MetasRepositorio, type FilialIndicador } from '../metas/metas.repositorio';
import { chaveMes, recorteDoMes, resolverRecorte, type Recorte } from '../metas/recorte';
import { NotaFrotaRepositorio } from './nota-frota.repositorio';
import type { AgrupamentoNota, ChamadoNota, FiltrosNota, PessoaNota } from './nota-frota.schema';

const HORA_MS = 3_600_000;
const ABERTOS = new Set(['aberto', 'em_andamento', 'aguardando']);

/** Resolvido dentro do prazo, ou ainda aberto e dentro do prazo. */
export function chamadoNoPrazo(c: ChamadoNota, agora: Date): boolean {
  const fim = c.resolvidoEm ?? (ABERTOS.has(c.status) ? agora : null);
  if (!fim) return false;
  return (fim.getTime() - c.abertoEm.getTime()) / HORA_MS <= c.slaHoras;
}

/** Pelo menos um celular e, para condutor, a validade da CNH. */
export const cadastroCompleto = (p: PessoaNota) =>
  p.telefones > 0 && (p.papel !== 'condutor' || p.cnhValidade !== null);

export interface NotaDaFilial extends NotaFrota {
  filialId: string;
  filial: string;
  cidade: string;
  empresaId: string | null;
  empresa: string | null;
}

export interface ItemNota {
  chave: string;
  rotulo: string;
  empresa?: string | null;
  nota: number | null;
  faixa: NotaFrota['faixa'];
  componentes: NotaFrota['componentes'];
  motivo: string;
}

const rotuloMes = (mes: string) => `${mes.slice(5)}/${mes.slice(0, 4)}`;

@Injectable()
export class NotaFrotaService {
  constructor(
    private readonly repo: NotaFrotaRepositorio,
    private readonly base: MetasRepositorio,
  ) {}

  async nota(f: FiltrosNota, usuario: Autenticado, agora = new Date()) {
    const recorte = resolverRecorte(f, escopoDaSessao(usuario), agora);
    const { geral, itens } = await this.agrupada(recorte, f.agrupar, agora);
    return {
      periodo: { de: chaveMes(recorte.meses[0]!), ate: chaveMes(recorte.meses.at(-1)!) },
      pesos: PESOS_NOTA_PADRAO,
      geral,
      itens,
    };
  }

  /** Nota geral e itens agrupados por filial, empresa ou mês (para a tela e a diretoria). */
  async agrupada(recorte: Recorte, agrupar: AgrupamentoNota, agora = new Date()) {
    const { filiais, dados } = await this.entradas(recorte, agora);
    const todas = filiais.map((fl) => fl.id);
    const geral = calcularNotaFrota(juntar(dados, todas));
    const item = (chave: string, rotulo: string, e: EntradaNota, empresa?: string | null) => ({
      chave,
      rotulo,
      ...(empresa !== undefined ? { empresa } : {}),
      ...calcularNotaFrota(e),
    });
    let itens: ItemNota[];
    if (agrupar === 'mes') {
      itens = recorte.meses.map((m) => {
        const k = chaveMes(m);
        return item(k, rotuloMes(k), juntar(dados, todas, k));
      });
    } else if (agrupar === 'empresa') {
      const grupos = new Map<string, { rotulo: string; ids: string[] }>();
      for (const fl of filiais) {
        const k = fl.empresaId ?? 'sem_empresa';
        const g = grupos.get(k) ?? { rotulo: fl.empresa ?? 'Sem empresa', ids: [] };
        g.ids.push(fl.id);
        grupos.set(k, g);
      }
      itens = [...grupos].map(([k, g]) => item(k, g.rotulo, juntar(dados, g.ids)));
    } else {
      itens = filiais.map((fl) => item(fl.id, fl.cidade, juntar(dados, [fl.id]), fl.empresa));
    }
    if (agrupar !== 'mes') {
      itens = itens
        .filter((i) => i.nota !== null)
        .sort((a, b) => b.nota! - a.nota! || a.rotulo.localeCompare(b.rotulo));
    }
    return { geral, itens };
  }

  /** Nota de cada filial no período, da melhor para a pior (sem nota fica de fora). */
  async porFilial(
    recorte: Recorte,
    agora = new Date(),
  ): Promise<{ geral: NotaFrota; filiais: NotaDaFilial[] }> {
    const { filiais, dados } = await this.entradas(recorte, agora);
    const porFilial = filiais
      .map((fl) => ({
        filialId: fl.id,
        filial: fl.cidade,
        cidade: fl.cidade,
        empresaId: fl.empresaId,
        empresa: fl.empresa,
        ...calcularNotaFrota(juntar(dados, [fl.id])),
      }))
      .filter((n) => n.nota !== null)
      .sort((a, b) => b.nota! - a.nota! || a.filial.localeCompare(b.filial));
    return {
      geral: calcularNotaFrota(
        juntar(
          dados,
          filiais.map((fl) => fl.id),
        ),
      ),
      filiais: porFilial,
    };
  }

  /** Por filial: checklists e chamados de cada mês (AAAA-MM) e o cadastro atual. */
  private async entradas(recorte: Recorte, agora: Date) {
    const dados = new Map<string, DadosFilial>();
    if (recorte.vazio) return { filiais: [] as FilialIndicador[], dados };
    const [filiais, veiculos, chamados, pessoas] = await Promise.all([
      this.base.filiais(recorte),
      this.base.veiculos(recorte),
      this.repo.chamados(recorte),
      this.repo.pessoas(recorte),
    ]);
    const entregas = await this.base.entregasChecklist(
      veiculos.map((v) => v.id),
      inicioLeituraEntregas(recorte.inicio),
      recorte.fim,
    );
    const ativas: FilialIndicador[] = [];
    for (const fl of filiais) {
      const vs = veiculos.filter((v) => v.filialId === fl.id).map((v) => v.id);
      // cadastro completo: só pessoas ativas DA PRÓPRIA filial (histórico usa o cadastro atual)
      const ps = pessoas.filter((p) => p.filialId === fl.id);
      if (!vs.length && !ps.length) continue;
      ativas.push(fl);
      const porMes = new Map<string, EntradaNota>();
      for (const mes of recorte.meses) {
        const doMes = recorteDoMes(recorte, mes);
        const cs = chamados.filter(
          (c) =>
            c.filialId === fl.id &&
            c.abertoEm.getTime() >= doMes.inicio.getTime() &&
            c.abertoEm.getTime() < doMes.fim.getTime(),
        );
        const checklists = checklistsPorVeiculo(vs, entregas, {
          inicio: doMes.inicio,
          fim: doMes.fim,
          agora,
        });
        porMes.set(chaveMes(mes), {
          ...ZERO,
          checklists: somarChecklists(checklists, vs),
          chamados: {
            noPrazo: cs.filter((c) => chamadoNoPrazo(c, agora)).length,
            total: cs.length,
          },
          chamadosComResponsavel: {
            comResponsavel: cs.filter((c) => !!c.responsavel?.trim()).length,
            total: cs.length,
          },
        });
      }
      dados.set(fl.id, {
        porMes,
        cadastros: { completos: ps.filter(cadastroCompleto).length, total: ps.length },
      });
    }
    return { filiais: ativas, dados };
  }
}

interface DadosFilial {
  porMes: Map<string, EntradaNota>;
  cadastros: EntradaNota['cadastros'];
}

const ZERO: EntradaNota = {
  checklists: { emDia: 0, total: 0 },
  chamados: { noPrazo: 0, total: 0 },
  cadastros: { completos: 0, total: 0 },
  chamadosComResponsavel: { comResponsavel: 0, total: 0 },
};

/** Soma as filiais (todos os meses, ou um só); o cadastro de cada filial entra uma vez. */
export function juntar(
  dados: Map<string, DadosFilial>,
  filialIds: Iterable<string>,
  mes?: string,
): EntradaNota {
  const es: EntradaNota[] = [];
  for (const id of filialIds) {
    const d = dados.get(id);
    if (!d) continue;
    if (mes) {
      const m = d.porMes.get(mes);
      if (m) es.push(m);
    } else {
      es.push(...d.porMes.values());
    }
    es.push({ ...ZERO, cadastros: d.cadastros });
  }
  return somarEntradasNota(es);
}
