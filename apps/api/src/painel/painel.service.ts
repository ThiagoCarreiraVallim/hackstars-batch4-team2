import {
  agruparOrcamento,
  calcularNotaFrota,
  checklistVencido,
  diaEmMt,
  limiteChecklist,
  situacaoVencimento,
  totalizarOrcamento,
  type NotaFrota,
  type PesosNota,
} from '@frota/domain';
import { restringir } from '@frota/auth';
import { Injectable } from '@nestjs/common';
import { AbastecimentosService } from '../abastecimentos/abastecimentos.service';
import type { ConsumoResposta } from '../abastecimentos/abastecimentos.schema';
import type { Escopo as EscopoSessao } from '../auth/escopo';
import { dataIso, fimDiaMt, inicioDiaMt, mesAtual, mesSeguinte } from '../comum/consulta';
import { PainelRepositorio } from './painel.repositorio';
import type {
  AlertaDados,
  ChamadoPainel,
  CondutorPainel,
  Escopo,
  Excecao,
  FiltrosNota,
  FiltrosPainel,
  Kpi,
  Tom,
  VeiculoPainel,
} from './painel.schema';

const HORA_MS = 3_600_000;
const STATUS_ABERTOS = new Set(['aberto', 'em_andamento', 'aguardando']);
const MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
];

const brl = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });
const pct = (n: number | null) => (n === null ? '—' : `${Math.round(n * 100)}%`);
const placaHifen = (p: string) => `${p.slice(0, 3)}-${p.slice(3)}`;
const ddmm = (d: Date) => dataIso(d)!.slice(5).split('-').reverse().join('/');
const num = (n: number, casas = 2) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });

/**
 * Área do painel = filtro pedido ∩ escopo da sessão (C4); período explícito, senão o mês
 * (padrão: mês atual em MT). Filtro fora da área: `vazio` (o painel sai zerado, sem 403).
 */
export function resolverEscopo(
  f: FiltrosPainel,
  agora: Date,
  sessao: EscopoSessao = {},
): Escopo & { rotulo: string } {
  const base = { ...restringir(f, sessao), veiculoId: f.veiculoId };
  if (f.desde || f.ate) {
    const desde = f.desde ?? new Date(Date.UTC(1970, 0, 1));
    const ate = f.ate ?? new Date(diaEmMt(agora));
    return {
      ...base,
      inicio: inicioDiaMt(desde),
      fim: fimDiaMt(ate),
      rotulo: `${ddmm(desde)} a ${ddmm(ate)}`,
    };
  }
  const mes = f.mes ?? mesAtual(agora);
  return {
    ...base,
    inicio: inicioDiaMt(mes),
    fim: inicioDiaMt(mesSeguinte(mes)),
    rotulo: `${MESES[mes.getUTCMonth()]}/${mes.getUTCFullYear()}`,
  };
}

export const chamadoNoPrazo = (c: ChamadoPainel, agora: Date) =>
  ((c.resolvidoEm ?? agora).getTime() - c.abertoEm.getTime()) / HORA_MS <= c.slaHoras;

/** Veículo com cadastro completo: departamento, combustível, cartão e condutor (ou coletivo). */
export const veiculoCompleto = (v: VeiculoPainel) =>
  !!v.departamentoId &&
  !!v.combustivel &&
  !!v.cartaoFinal &&
  (!!v.condutorId || v.uso === 'coletivo');
const condutorCompleto = (c: CondutorPainel) => !!c.telefone;

@Injectable()
export class PainelService {
  constructor(
    private readonly repo: PainelRepositorio,
    private readonly abastecimentos: AbastecimentosService,
  ) {}

  async painel(f: FiltrosPainel, sessao: EscopoSessao = {}, agora = new Date()) {
    const escopo = resolverEscopo(f, agora, sessao);
    const [veiculos, filiais] = await Promise.all([
      this.repo.veiculos(escopo),
      this.repo.filiais(escopo),
    ]);
    const base = {
      visao: f.visao,
      mes: escopo.rotulo,
      periodo: { inicio: escopo.inicio, fim: escopo.fim },
      atualizadoEm: agora,
      totalVeiculos: veiculos.length,
      totalFiliais: filiais.length,
    };
    if (f.visao === 'estrategica')
      return { ...base, ...(await this.estrategica(escopo, veiculos)) };
    if (f.visao === 'diretoria') {
      return { ...base, ...(await this.diretoria(escopo, f, veiculos, filiais, agora)) };
    }
    return { ...base, ...(await this.operacional(escopo, veiculos, agora)) };
  }

  // --- operacional: o que precisa de ação hoje -------------------------------------------

  private async operacional(escopo: Escopo, veiculos: VeiculoPainel[], agora: Date) {
    const [chamados, liberacoes, multas, condutores, recusados] = await Promise.all([
      this.repo.chamados(escopo),
      this.repo.liberacoesAtivas(escopo, agora),
      this.repo.multasComPrazo(escopo),
      this.repo.condutores(escopo),
      this.abastecimentos.listar(
        { ...this.filtrosAbastecimento(escopo), status: 'recusado', limite: 200, offset: 0 },
        escopoDaArea(escopo),
      ),
    ]);
    const ids = new Set(veiculos.map((v) => v.id));
    const atrasados = veiculos
      .filter((v) => checklistVencido(v.ultimoChecklistEm, agora))
      .map((v) => ({
        veiculoId: v.id,
        placa: v.placa,
        ultimoChecklistEm: v.ultimoChecklistEm,
        venceuEm: v.ultimoChecklistEm ? limiteChecklist(v.ultimoChecklistEm) : null,
      }));
    const abertos = chamados
      .filter((c) => STATUS_ABERTOS.has(c.status))
      .map((c) => ({
        ...c,
        noPrazo: chamadoNoPrazo(c, agora),
        venceEm: new Date(c.abertoEm.getTime() + c.slaHoras * HORA_MS),
      }));
    const noPrazo = abertos.filter((c) => c.noPrazo).length;
    const bloqueados = veiculos
      .filter((v) => v.cartaoStatus === 'bloqueado' || v.situacao === 'bloqueado')
      .map((v) => ({
        veiculoId: v.id,
        placa: v.placa,
        motivo: v.cartaoMotivo,
        desde: v.cartaoAtualizadoEm,
      }));
    const cnh = condutores
      .map((c) => ({ c, v: situacaoVencimento(c.cnhValidade, agora, 30) }))
      .filter(({ v }) => v.situacao === 'vencido' || v.situacao === 'vencendo');
    const prazosMulta = multas
      .map((m) => ({ m, v: situacaoVencimento(m.prazoIndicacao ?? m.prazoRecurso, agora, 7) }))
      .filter(({ v }) => v.situacao === 'vencendo' || v.situacao === 'vencido');
    const recusadosDoEscopo = recusados.filter((a) => ids.has(a.veiculoId));
    const emDia = veiculos.length - atrasados.length;

    const kpis: Kpi[] = [
      {
        rotulo: 'Veículos ativos',
        valor: String(veiculos.length),
        variacao: `${veiculos.filter((v) => v.situacao === 'manutencao').length} em manutenção`,
        tom: 'neutro',
      },
      {
        rotulo: 'Checklists em dia',
        valor: pct(veiculos.length ? emDia / veiculos.length : null),
        variacao: `${emDia} de ${veiculos.length} · ${atrasados.length} atrasados`,
        tom: atrasados.length === 0 ? 'sucesso' : 'atencao',
      },
      {
        rotulo: 'Chamados abertos',
        valor: String(abertos.length),
        variacao: `${noPrazo} no prazo · ${abertos.length - noPrazo} fora`,
        tom: abertos.length - noPrazo > 0 ? 'critico' : 'neutro',
      },
      {
        rotulo: 'Bloqueados no Prime',
        valor: String(bloqueados.length),
        variacao: `${liberacoes.length} com liberação de emergência`,
        tom: bloqueados.length > 0 ? 'critico' : 'sucesso',
      },
      {
        rotulo: 'Abastecimentos recusados',
        valor: String(recusadosDoEscopo.length),
        variacao: 'no período',
        tom: recusadosDoEscopo.length > 0 ? 'atencao' : 'neutro',
      },
    ];

    const excecoes: Excecao[] = [];
    if (bloqueados.length) {
      excecoes.push({
        id: 'bloq',
        rotulo: 'Bloqueado',
        tom: 'critico',
        funcionalidade: 'F04',
        texto: `${bloqueados.length} veículo${bloqueados.length > 1 ? 's' : ''} bloqueado${bloqueados.length > 1 ? 's' : ''} no Prime: ${bloqueados
          .slice(0, 5)
          .map((b) => placaHifen(b.placa))
          .join(', ')}`,
        origem: 'prime',
        href: '/veiculos?situacao=bloqueado',
      });
    }
    for (const l of liberacoes) {
      excecoes.push({
        id: `emerg-${l.veiculoId}`,
        rotulo: 'Emergência',
        tom: 'atencao',
        funcionalidade: 'F04',
        texto: `${placaHifen(l.placa)} com liberação de emergência${l.litrosMax ? ` de ${l.litrosMax} L` : ''} até ${l.validaAte.toISOString().slice(11, 16)} UTC`,
        origem: 'prime',
        origemTexto: 'auditoria',
        href: `/veiculos/${l.placa}`,
      });
    }
    if (atrasados.length) {
      excecoes.push({
        id: 'checklist',
        rotulo: 'Checklist',
        tom: 'atencao',
        funcionalidade: 'F04',
        texto: `${atrasados.length} veículo${atrasados.length > 1 ? 's' : ''} com checklist semanal atrasado`,
        origem: 'checklist',
        href: '/veiculos',
      });
    }
    for (const { m, v } of prazosMulta) {
      excecoes.push({
        id: `multa-${m.id}`,
        rotulo: 'Prazo',
        tom: v.situacao === 'vencido' ? 'critico' : 'atencao',
        funcionalidade: 'F10',
        texto: `Multa ${m.ait ? `AIT ${m.ait} ` : ''}de ${placaHifen(m.placa)}: indicar condutor · ${v.motivo.toLowerCase()}`,
        origem: 'manual',
        href: `/veiculos/${m.placa}`,
      });
    }
    if (cnh.length) {
      excecoes.push({
        id: 'cnh',
        rotulo: 'Vencimento',
        tom: cnh.some(({ v }) => v.situacao === 'vencido') ? 'critico' : 'info',
        funcionalidade: 'F12',
        texto: `${cnh.length} CNH${cnh.length > 1 ? 's' : ''} vencida${cnh.length > 1 ? 's' : ''} ou vencendo nos próximos 30 dias`,
        origem: 'manual',
        href: '/condutores?cnh=alerta',
      });
    }

    const alertas: AlertaDados[] = recusadosDoEscopo.slice(0, 10).map((a) => ({
      id: `rec-${a.id}`,
      tipo: 'abastecimento_recusado',
      rotulo: 'Recusado',
      tom: 'atencao',
      texto: `${placaHifen(a.placa)}: ${a.mensagemPrime ?? a.motivoRecusa ?? 'abastecimento recusado'}`,
      meta: `Prime · ${ddmm(a.ocorridoEm)}${a.codigoBloqueio ? ` · ${a.codigoBloqueio}` : ''}`,
    }));

    return {
      kpis,
      excecoes,
      alertas,
      checklistsAtrasados: atrasados,
      chamadosAbertos: abertos,
      bloqueios: bloqueados,
      cnhAlerta: cnh.map(({ c, v }) => ({
        condutorId: c.id,
        nome: c.nome,
        cnhValidade: dataIso(c.cnhValidade),
        ...v,
      })),
      simulado: false,
    };
  }

  // --- estratégica: consumo, custo e orçamento ---------------------------------------------

  private async estrategica(escopo: Escopo, veiculos: VeiculoPainel[]) {
    const [consumo, orcamento] = await Promise.all([
      this.consumo(escopo, veiculos),
      this.repo.orcamento(escopo),
    ]);
    const tot = totalConsumo(consumo);
    const ano = totalizarOrcamento(orcamento);
    const porArea = [...agruparOrcamento(orcamento, (l) => l.area)].map(([area, t]) => ({
      area,
      ...t,
    }));
    const porAreaCategoria = [
      ...agruparOrcamento(orcamento, (l) => `${l.area}|${l.categoria}|${l.origem}`),
    ].map(([k, t]) => {
      const [area, categoria, origem] = k.split('|');
      return { area, categoria, origem, ...t };
    });
    const desvios = porAreaCategoria
      .filter((l) => l.desvio > 0)
      .sort((a, b) => b.desvio - a.desvio);
    const fora = consumo.filter((c) => c.foraDaFaixa);
    const kpis: Kpi[] = [
      {
        rotulo: 'Consumo médio',
        valor: tot.kmPorLitro === null ? '—' : `${num(tot.kmPorLitro)} km/l`,
        variacao: `${fora.length} veículo${fora.length === 1 ? '' : 's'} fora da faixa`,
        tom: fora.length ? 'atencao' : 'sucesso',
      },
      {
        rotulo: 'Custo por km',
        valor: tot.custoPorKm === null ? '—' : brl(tot.custoPorKm),
        variacao: `${num(tot.kmRodado, 0)} km rodados`,
        tom: 'neutro',
      },
      {
        rotulo: 'Gasto com combustível',
        valor: brl(tot.valor),
        variacao: `${num(tot.litros, 0)} L no período`,
        tom: 'neutro',
      },
      {
        rotulo: 'Orçado × realizado',
        valor: pct(ano.percentualApurado),
        variacao: ano.dentroDaMeta
          ? `dentro da meta · ${pct(ano.percentualMeta)} do ano`
          : `${brl(ano.desvio)} acima do previsto`,
        tom: ano.linhas === 0 ? 'neutro' : ano.dentroDaMeta ? 'sucesso' : 'critico',
      },
    ];
    return {
      kpis,
      consumo: { ...tot, veiculos: consumo, foraDaFaixa: fora.length },
      orcamento: { total: ano, porArea, porAreaCategoria },
      desvios,
      excecoes: desvios.slice(0, 5).map((d): Excecao => ({
        id: `desvio-${d.area}-${d.categoria}-${d.origem}`,
        rotulo: 'Desvio',
        tom: 'critico',
        funcionalidade: 'F11',
        texto: `${d.area} · ${d.categoria}: ${brl(d.desvio)} acima do previsto`,
        origem:
          d.origem === 'cartao_prime' ? 'prime' : d.origem === 'locadora' ? 'fatura' : 'manual',
        href: '/orcamento',
      })),
      simulado: false,
    };
  }

  // --- diretoria: poucos números por empresa e filial, com a Nota da Frota ----------------

  private async diretoria(
    escopo: Escopo,
    f: FiltrosPainel,
    veiculos: VeiculoPainel[],
    filiais: { id: string; nome: string; cidade: string; empresaId: string | null }[],
    agora: Date,
  ) {
    const [consumo, orcamento, empresas, notas] = await Promise.all([
      this.consumo(escopo, veiculos),
      this.repo.orcamento(escopo),
      this.repo.empresas(),
      this.notaFrota(
        { ...f, pesoChecklists: 25, pesoChamados: 25, pesoCadastros: 25, pesoTempo: 25 },
        escopoDaArea(escopo),
        agora,
      ),
    ]);
    const filialDe = new Map(veiculos.map((v) => [v.id, v.filialId]));
    const empresaDaFilial = new Map(filiais.map((fl) => [fl.id, fl.empresaId]));
    const porFilial = filiais.map((fl) => {
      const doConsumo = consumo.filter((c) => filialDe.get(c.veiculoId) === fl.id);
      const nota = notas.filiais.find((n) => n.filialId === fl.id);
      return {
        filialId: fl.id,
        filial: fl.cidade,
        empresaId: fl.empresaId,
        veiculos: veiculos.filter((v) => v.filialId === fl.id).length,
        ...totalConsumo(doConsumo),
        orcamento: totalizarOrcamento(orcamento.filter((o) => o.filialId === fl.id)),
        nota: nota?.nota ?? null,
        faixa: nota?.faixa ?? 'sem_dados',
      };
    });
    const porEmpresa = empresas
      .map((e) => {
        const daEmpresa = porFilial.filter((p) => empresaDaFilial.get(p.filialId) === e.id);
        const comNota = daEmpresa.filter((p) => p.nota !== null);
        return {
          empresaId: e.id,
          empresa: e.nome,
          veiculos: daEmpresa.reduce((s, p) => s + p.veiculos, 0),
          gastoCombustivel: Math.round(daEmpresa.reduce((s, p) => s + p.valor, 0) * 100) / 100,
          nota: comNota.length
            ? Math.round(
                (comNota.reduce((s, p) => s + p.nota! * p.veiculos, 0) /
                  Math.max(
                    1,
                    comNota.reduce((s, p) => s + p.veiculos, 0),
                  )) *
                  10,
              ) / 10
            : null,
        };
      })
      .filter((e) => e.veiculos > 0);
    const tot = totalConsumo(consumo);
    const ano = totalizarOrcamento(orcamento);
    const kpis: Kpi[] = [
      {
        rotulo: 'Nota da Frota',
        valor: notas.geral.nota === null ? '—' : num(notas.geral.nota, 0),
        variacao: `${notas.filiais.filter((n) => n.faixa === 'critica').length} filial(is) em faixa crítica`,
        tom: tomDaFaixa(notas.geral.faixa),
      },
      {
        rotulo: 'Custo por km',
        valor: tot.custoPorKm === null ? '—' : brl(tot.custoPorKm),
        variacao: `${veiculos.length} veículos`,
        tom: 'neutro',
      },
      {
        rotulo: 'Orçado × realizado',
        valor: pct(ano.percentualApurado),
        variacao: ano.dentroDaMeta ? 'dentro da meta do ano' : `${brl(ano.desvio)} acima`,
        tom: ano.linhas === 0 ? 'neutro' : ano.dentroDaMeta ? 'sucesso' : 'critico',
      },
    ];
    return { kpis, notaFrota: notas.geral, porEmpresa, porFilial, excecoes: [], simulado: false };
  }

  // --- Nota da Frota -----------------------------------------------------------------------

  async notaFrota(f: FiltrosNota, sessao: EscopoSessao = {}, agora = new Date()) {
    const escopo = resolverEscopo(f, agora, sessao);
    const pesos: PesosNota = {
      checklists_em_dia: f.pesoChecklists,
      chamados_no_prazo: f.pesoChamados,
      cadastros_completos: f.pesoCadastros,
      tempo_resposta: f.pesoTempo,
    };
    const [filiais, veiculos, chamados, condutores] = await Promise.all([
      this.repo.filiais(escopo),
      this.repo.veiculos(escopo),
      this.repo.chamados(escopo),
      this.repo.condutores(escopo),
    ]);
    const calcular = (
      vs: VeiculoPainel[],
      cs: ChamadoPainel[],
      ps: CondutorPainel[],
    ): NotaFrota => {
      const tempos = cs.map(
        (c) => ((c.resolvidoEm ?? agora).getTime() - c.abertoEm.getTime()) / HORA_MS,
      );
      const media = (xs: number[]) =>
        xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null;
      return calcularNotaFrota(
        {
          checklists: {
            emDia: vs.filter((v) => !checklistVencido(v.ultimoChecklistEm, agora)).length,
            total: vs.length,
          },
          chamados: {
            noPrazo: cs.filter((c) => chamadoNoPrazo(c, agora)).length,
            total: cs.length,
          },
          cadastros: {
            completos: vs.filter(veiculoCompleto).length + ps.filter(condutorCompleto).length,
            total: vs.length + ps.length,
          },
          tempoResposta: {
            horasMedias: media(tempos),
            slaMedioHoras: media(cs.map((c) => c.slaHoras)),
          },
        },
        pesos,
      );
    };
    const porFilial = filiais
      .map((fl) => {
        const vs = veiculos.filter((v) => v.filialId === fl.id);
        const cs = chamados.filter((c) => c.filialId === fl.id);
        const ps = condutores.filter((c) => c.filialId === fl.id);
        return { filialId: fl.id, filial: fl.cidade, veiculos: vs.length, ...calcular(vs, cs, ps) };
      })
      .filter((n) => n.veiculos > 0)
      .sort((a, b) => (b.nota ?? -1) - (a.nota ?? -1));
    return {
      mes: escopo.rotulo,
      pesos,
      geral: calcular(veiculos, chamados, condutores),
      filiais: porFilial,
    };
  }

  private filtrosAbastecimento(e: Escopo) {
    // o período do painel é [inicio, fim) em UTC; os filtros de abastecimento são dias de MT
    const desde = new Date(e.inicio.getTime() - 4 * HORA_MS);
    const ate = new Date(e.fim.getTime() - 4 * HORA_MS - 86_400_000);
    return { veiculoId: e.veiculoId, desde, ate };
  }

  private async consumo(e: Escopo, veiculos: VeiculoPainel[]) {
    const ids = new Set(veiculos.map((v) => v.id));
    const consumo = await this.abastecimentos.consumo(
      this.filtrosAbastecimento(e),
      escopoDaArea(e),
    );
    return consumo.filter((c) => ids.has(c.veiculoId));
  }
}

/**
 * A área já resolvida volta a ser um escopo: abastecimentos (pelo veículo; o painel ainda
 * filtra pelos veículos dele) e a Nota da Frota da visão diretoria. `vazio` continua vazio.
 */
export function escopoDaArea(e: Escopo): EscopoSessao {
  if (e.vazio) return { filialIds: [] };
  return { empresaIds: e.empresaIds, filialIds: e.filialIds, departamentoIds: e.departamentoIds };
}

function tomDaFaixa(faixa: string): Tom {
  return faixa === 'boa'
    ? 'sucesso'
    : faixa === 'atencao'
      ? 'atencao'
      : faixa === 'critica'
        ? 'critico'
        : 'neutro';
}

/** Totais do período: km/l = km ÷ litros consumidos (soma dos veículos com consumo calculado). */
export function totalConsumo(consumo: ConsumoResposta[]) {
  const comKm = consumo.filter(
    (c) => c.kmRodado !== null && c.kmPorLitro !== null && c.kmPorLitro > 0,
  );
  const kmRodado = comKm.reduce((s, c) => s + c.kmRodado!, 0);
  const litrosConsumidos = comKm.reduce((s, c) => s + c.kmRodado! / c.kmPorLitro!, 0);
  const custo = comKm.reduce((s, c) => s + (c.custoPorKm ?? 0) * c.kmRodado!, 0);
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    litros: r2(consumo.reduce((s, c) => s + c.litros, 0)),
    valor: r2(consumo.reduce((s, c) => s + c.valor, 0)),
    kmRodado,
    kmPorLitro: litrosConsumidos > 0 ? r2(kmRodado / litrosConsumidos) : null,
    custoPorKm: kmRodado > 0 ? r2(custo / kmRodado) : null,
  };
}
