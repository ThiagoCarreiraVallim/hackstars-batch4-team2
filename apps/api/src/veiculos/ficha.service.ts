import { formatarCelular, mascararCelular } from '@frota/auth';
import {
  calcularConsumo,
  kmPorDia,
  preverRevisao,
  situacaoCrlv,
  situacaoVencimento,
  INTERVALO_REVISAO_PADRAO_KM,
  type LeituraKm,
} from '@frota/domain';
import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { escopoDaSessao, type Escopo } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { podeVerDadosPessoais } from '../comum/dados-pessoais';
import { dataIso, mesAtual } from '../comum/consulta';
import { AuditoriaService } from '../core/auditoria.service';
import {
  FichaVeiculoRepositorio,
  type DocumentoCrlv,
  type EventoBruto,
  type VeiculoBase,
} from './ficha.repositorio';
import type {
  CnhSituacao,
  CondutorFicha,
  CrlvMetadados,
  EventoLinhaDoTempo,
  FichaResposta,
  FiltrosGestao,
  Frota,
  IntervaloRevisao,
  IntervaloRevisaoEntrada,
  RevisaoResposta,
  SituacaoCrlvLiberacao,
  VeiculoGestao,
  VincularCondutores,
} from './ficha.schema';

const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_DIAS = 90;
/** Mato Grosso: UTC-4 o ano todo. */
const FUSO_MT_MS = 4 * 60 * 60 * 1000;

/** `vinculo_prime` manda; sem ele, contrato `proprio` = própria e locadora = locada. */
export function frotaDe(v: Pick<VeiculoBase, 'vinculo' | 'contrato'>): Frota {
  if (v.vinculo) return v.vinculo === 'locado' ? 'locada' : 'propria';
  return v.contrato && v.contrato !== 'proprio' ? 'locada' : 'propria';
}

export function dentroDoEscopo(v: VeiculoBase, e: Escopo): boolean {
  return (
    (!e.empresaIds || (v.empresaId !== null && e.empresaIds.includes(v.empresaId))) &&
    (!e.filialIds || e.filialIds.includes(v.filialId)) &&
    (!e.departamentoIds ||
      (v.departamentoId !== null && e.departamentoIds.includes(v.departamentoId)))
  );
}

export function cnhSituacao(validade: Date | null, agora: Date): CnhSituacao {
  const s = situacaoVencimento(validade, agora, 30).situacao;
  return s === 'vencido'
    ? 'vencida'
    : s === 'vencendo'
      ? 'vence_30d'
      : s === 'em_dia'
        ? 'valida'
        : 'sem_dado';
}

export function crlvMetadados(d: DocumentoCrlv, agora: Date): CrlvMetadados {
  return {
    documentoId: d.id,
    vencimento: dataIso(d.vencimento),
    situacaoVencimento: situacaoCrlv(d.vencimento, agora),
    exercicio: d.exercicio,
    liberado: d.liberadoCondutor,
    liberadoEm: d.liberadoEm,
    enviadoEm: d.enviadoEm,
    sha256: d.sha256,
    mimetype: d.mimetype,
  };
}

export function resumoCrlv(d: DocumentoCrlv | undefined, agora: Date) {
  const situacao: SituacaoCrlvLiberacao = !d?.url
    ? 'sem_documento'
    : d.liberadoCondutor
      ? 'liberado'
      : 'nao_liberado';
  return {
    situacao,
    vencimento: dataIso(d?.vencimento),
    situacaoVencimento: situacaoCrlv(d?.vencimento, agora),
  };
}

/** Início do mês corrente em MT, como instante (00:00 de Cuiabá). */
export function inicioDoMesMt(agora: Date): Date {
  return new Date(mesAtual(agora).getTime() + FUSO_MT_MS);
}

export const ROTULOS_ACAO: Readonly<Record<string, string>> = {
  'veiculo.criado': 'Veículo cadastrado',
  'veiculo.atualizado': 'Dados do veículo alterados',
  'veiculo.condutores_alterados': 'Condutores vinculados alterados',
  'veiculo.crlv_baixado': 'CRLV baixado',
  'documento.crlv_enviado': 'CRLV enviado',
  'documento.crlv_liberado': 'CRLV liberado para o condutor',
  'documento.crlv_revogado': 'CRLV revogado para o condutor',
};

const ROTULOS_PRAZO: Record<string, string> = {
  no_prazo: 'no prazo',
  em_aprovacao: 'em aprovação',
  aprovado_automatico: 'aprovado automaticamente',
  aprovado_gestor: 'aprovado pelo gestor',
};

const litrosFmt = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const moedaFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const moeda = (v: number) => moedaFmt.format(v).replace(/\u00a0/g, ' ');

/** Texto de um evento da linha do tempo. Auditoria: só a ação e o ator, nunca `dados`. */
export function paraEvento(e: EventoBruto): EventoLinhaDoTempo {
  switch (e.tipo) {
    case 'checklist': {
      const situacao =
        e.revisao === 'recusado' ? 'recusado' : (ROTULOS_PRAZO[e.prazoSituacao] ?? e.prazoSituacao);
      return { em: e.em, tipo: e.tipo, texto: `Checklist · ${e.nome ?? '—'} · ${situacao}` };
    }
    case 'abastecimento': {
      const base = `Abastecimento · ${litrosFmt.format(e.litros)} L · ${e.posto} · ${moeda(e.valor)}`;
      const bloqueio =
        e.status === 'recusado' ? ` · bloqueado: ${e.motivoRecusa ?? 'regra do Prime'}` : '';
      return { em: e.em, tipo: e.tipo, texto: base + bloqueio };
    }
    case 'chamado':
      return {
        em: e.em,
        tipo: e.tipo,
        texto: `Chamado ${e.id.slice(0, 8).toUpperCase()} · ${e.categoria}`,
        href: `/chamados?id=${e.id}`,
      };
    case 'auditoria':
      return {
        em: e.em,
        tipo: e.tipo,
        texto: `${ROTULOS_ACAO[e.acao] ?? e.acao}${e.ator ? ` · ${e.ator}` : ''}`,
      };
  }
}

/** Lista de gestão, ficha, condutores vinculados, linha do tempo e intervalo de revisão (F01). */
@Injectable()
export class FichaVeiculoService {
  constructor(
    private readonly repo: FichaVeiculoRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Veículo dentro do escopo C4 da sessão; fora dele, 404 (não revela que existe). */
  async veiculo(id: string, usuario: Autenticado): Promise<VeiculoBase> {
    const v = await this.repo.base(id);
    if (!v || !dentroDoEscopo(v, escopoDaSessao(usuario))) {
      throw new NotFoundException('Veículo não encontrado.');
    }
    return v;
  }

  private async revisoes(base: VeiculoBase[], agora: Date) {
    const ids = base.map((v) => v.id);
    const desde = new Date(agora.getTime() - JANELA_DIAS * DIA_MS);
    const [leituras, programados, intervalos] = await Promise.all([
      this.repo.leituras(ids, desde),
      this.repo.kmProgramados(ids),
      this.repo.intervalos(),
    ]);
    const porVeiculo = new Map<string, LeituraKm[]>();
    for (const l of leituras) {
      const lista = porVeiculo.get(l.veiculoId) ?? [];
      lista.push({ em: l.em, km: l.km });
      porVeiculo.set(l.veiculoId, lista);
    }
    const programado = new Map(programados.map((p) => [p.veiculoId, p.kmPrevisto]));
    const intervalo = new Map(intervalos.map((i) => [`${i.marca}|${i.modelo}`, i.intervaloKm]));
    return new Map(
      base.map((v): [string, RevisaoResposta] => {
        const intervaloKm = intervalo.get(`${v.marca}|${v.modelo}`) ?? INTERVALO_REVISAO_PADRAO_KM;
        // o km atual também é leitura (hoje), para a média ir até agora
        const media = kmPorDia(
          [...(porVeiculo.get(v.id) ?? []), { em: agora, km: v.kmAtual }],
          agora,
          JANELA_DIAS,
        );
        const p = preverRevisao({
          kmAtual: v.kmAtual,
          intervaloKm,
          kmPorDia: media,
          kmProgramado: programado.get(v.id) ?? null,
          hoje: agora,
        });
        return [
          v.id,
          {
            kmAlvo: p.kmAlvo,
            faltaKm: p.faltaKm,
            dias: p.dias,
            dataEstimada: dataIso(p.dataEstimada),
            base: p.base,
            intervaloKm,
            kmPorDia: media,
            estimado: true,
          },
        ];
      }),
    );
  }

  async gestao(
    filtros: FiltrosGestao,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<VeiculoGestao[]> {
    const base = await this.repo.listarBase(filtros, escopoDaSessao(usuario));
    const ids = base.map((v) => v.id);
    const [vinculos, crlvs, revisoes] = await Promise.all([
      this.repo.vinculos(ids),
      this.repo.crlvs(ids),
      this.revisoes(base, agora),
    ]);
    const crlvPor = new Map(crlvs.map((c) => [c.veiculoId, c]));
    return base.map((v) => ({
      id: v.id,
      placa: v.placa,
      marca: v.marca,
      modelo: v.modelo,
      ano: v.ano,
      situacao: v.situacao,
      frota: frotaDe(v),
      vinculo: v.vinculo,
      cartaoStatus: v.cartaoStatus,
      empresaId: v.empresaId,
      filial: { id: v.filialId, nome: v.filialNome },
      departamento:
        v.departamentoId && v.departamentoNome
          ? { id: v.departamentoId, nome: v.departamentoNome }
          : null,
      condutores: vinculos
        .filter((c) => c.veiculoId === v.id)
        .map(({ pessoaId, nome, principal }) => ({ pessoaId, nome, principal })),
      kmAtual: v.kmAtual,
      revisao: revisoes.get(v.id)!,
      crlv: resumoCrlv(crlvPor.get(v.id), agora),
    }));
  }

  async ficha(id: string, usuario: Autenticado, agora = new Date()): Promise<FichaResposta> {
    const v = await this.veiculo(id, usuario);
    const inicioMes = inicioDoMesMt(agora);
    const desde90 = new Date(agora.getTime() - JANELA_DIAS * DIA_MS);
    const desde = new Date(Math.min(inicioMes.getTime(), desde90.getTime()));
    const [abast, [crlv], revisoes] = await Promise.all([
      this.repo.abastecimentos(id, desde),
      this.repo.crlvs([id]),
      this.revisoes([v], agora),
    ]);
    const doMes = abast.filter((a) => a.status === 'aprovado' && a.ocorridoEm >= inicioMes);
    const kmsMes = doMes.map((a) => a.km).filter((k): k is number => k !== null);
    const consumo = calcularConsumo(abast.filter((a) => a.ocorridoEm >= desde90));
    return {
      id: v.id,
      placa: v.placa,
      marca: v.marca,
      modelo: v.modelo,
      ano: v.ano,
      combustivel: v.combustivel,
      capacidadeTanqueL: v.capacidadeTanqueL,
      situacao: v.situacao,
      frota: frotaDe(v),
      vinculo: v.vinculo,
      cartaoStatus: v.cartaoStatus,
      cartaoMotivo: v.cartaoMotivo,
      filial: { id: v.filialId, nome: v.filialNome },
      departamento:
        v.departamentoId && v.departamentoNome
          ? { id: v.departamentoId, nome: v.departamentoNome }
          : null,
      primeAtualizadoEm: v.primeAtualizadoEm,
      kmAtual: v.kmAtual,
      kmNoMes: kmsMes.length ? Math.max(0, v.kmAtual - Math.min(...kmsMes)) : null,
      consumoKmL: consumo.kmPorLitro,
      gastoCombustivelMes: Math.round(doMes.reduce((s, a) => s + a.valor, 0) * 100) / 100,
      abastecimentosMes: doMes.length,
      revisao: revisoes.get(v.id)!,
      crlv: { ...resumoCrlv(crlv, agora), documento: crlv ? crlvMetadados(crlv, agora) : null },
    };
  }

  async condutores(id: string, usuario: Autenticado, agora = new Date()): Promise<CondutorFicha[]> {
    await this.veiculo(id, usuario);
    const desde = new Date(agora.getTime() - JANELA_DIAS * DIA_MS);
    const ver = podeVerDadosPessoais(usuario);
    return (await this.repo.condutoresFicha(id, desde)).map((c) => ({
      pessoaId: c.pessoaId,
      nome: c.nome,
      principal: c.principal,
      cargo: c.cargo,
      departamento: c.departamento,
      telefones: c.telefones.map((t) => (ver ? formatarCelular(t) : mascararCelular(t))),
      cnhValidade: dataIso(c.cnhValidade),
      cnhSituacao: cnhSituacao(c.cnhValidade, agora),
      checklists90d: c.checklists90d,
      abastecimentos90d: c.abastecimentos90d,
    }));
  }

  async vincular(
    id: string,
    corpo: VincularCondutores,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<CondutorFicha[]> {
    await this.veiculo(id, usuario);
    const pessoas = await this.repo.pessoas(corpo.condutorIds);
    const porId = new Map(pessoas.map((p) => [p.id, p]));
    for (const pid of corpo.condutorIds) {
      const p = porId.get(pid);
      if (!p) throw new UnprocessableEntityException('Pessoa não encontrada.');
      if (!p.ativo)
        throw new UnprocessableEntityException('Pessoa inativa não pode ser vinculada.');
    }
    const principal = corpo.principalId ?? corpo.condutorIds[0] ?? null;
    const ator = atorId(usuario);
    const antes = await this.repo.substituirCondutores(
      id,
      corpo.condutorIds,
      principal,
      ator,
      agora,
    );
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'veiculo.condutores_alterados',
      entidade: 'veiculo',
      entidadeId: id,
      dados: { antes, depois: corpo.condutorIds, principal },
    });
    return this.condutores(id, usuario, agora);
  }

  async linhaDoTempo(id: string, limite: number, usuario: Autenticado) {
    await this.veiculo(id, usuario);
    return (await this.repo.eventos(id, limite))
      .sort((a, b) => b.em.getTime() - a.em.getTime())
      .slice(0, limite)
      .map(paraEvento);
  }

  intervalos(): Promise<IntervaloRevisao[]> {
    return this.repo.intervalos();
  }

  async salvarIntervalo(
    entrada: IntervaloRevisaoEntrada,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<IntervaloRevisao> {
    const ator = atorId(usuario);
    const salvo = await this.repo.salvarIntervalo(entrada, ator, agora);
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'intervalo_revisao.alterado',
      entidade: 'intervalo_revisao',
      entidadeId: salvo.id,
      dados: { marca: salvo.marca, modelo: salvo.modelo, intervaloKm: salvo.intervaloKm },
    });
    return salvo;
  }
}
