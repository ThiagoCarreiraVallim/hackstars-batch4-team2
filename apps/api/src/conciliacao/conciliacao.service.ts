import { restringir } from '@frota/auth';
import { conciliarKm, kmPorHodometro, mesCuiaba } from '@frota/domain';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { ConciliacaoRepositorio } from './conciliacao.repositorio';
import type {
  AprovarConciliacao,
  DadosConciliacao,
  FiltrosConciliacao,
  Hodometro,
  LinhaConciliacao,
  VeiculoConciliacao,
} from './conciliacao.schema';

const porVeiculo = <T extends { veiculoId: string }>(itens: T[]) =>
  new Map(itens.map((i) => [i.veiculoId, i]));
const km = (h: Hodometro | undefined) => (h ? kmPorHodometro([h.minimo, h.maximo]) : null);

/** Uma linha por veículo com dado em alguma fonte; maior desvio primeiro. */
export function montarLinhas(
  veiculos: VeiculoConciliacao[],
  d: DadosConciliacao,
  toleranciaPct: number,
): LinhaConciliacao[] {
  const abastecido = porVeiculo(d.abastecido);
  const informado = porVeiculo(d.informado);
  const rastreado = porVeiculo(d.rastreado);
  const faturado = porVeiculo(d.faturado);
  const aprovacoes = porVeiculo(d.aprovacoes);
  const linhas: LinhaConciliacao[] = [];
  for (const v of veiculos) {
    const a = abastecido.get(v.id);
    const i = informado.get(v.id);
    const r = rastreado.get(v.id);
    const f = faturado.get(v.id);
    if (!a && !i && !r && !f) continue;
    const kmAbastecido = a && a.leituras >= 2 ? km(a) : null;
    const resultado = conciliarKm({
      kmAbastecido,
      kmRastreado: r?.km ?? null,
      kmFaturado: f?.km ?? null,
      toleranciaPct,
    });
    const aprovacao = aprovacoes.get(v.id);
    linhas.push({
      veiculoId: v.id,
      placa: v.placa,
      filialId: v.filialId,
      filial: v.filial,
      departamentoId: v.departamentoId,
      departamento: v.departamento,
      kmAbastecido,
      kmRastreado: r?.km ?? null,
      kmFaturado: f?.km ?? null,
      kmInformado: i && i.leituras >= 2 ? km(i) : null,
      ordensServico: f?.ordens ?? 0,
      fontesRastreador: r?.fontes ?? [],
      status: resultado.status,
      desvios: resultado.desvios,
      maiorDesvioPct: resultado.desvios.length
        ? Math.max(...resultado.desvios.map((x) => x.diferencaPct))
        : null,
      aprovacao: aprovacao
        ? {
            kmAbastecido: aprovacao.kmAbastecido,
            kmRastreado: aprovacao.kmRastreado,
            kmFaturado: aprovacao.kmFaturado,
            maiorDesvioPct: aprovacao.maiorDesvioPct,
            justificativa: aprovacao.justificativa,
            aprovadoPor: aprovacao.aprovadoPor,
            aprovadoEm: aprovacao.aprovadoEm,
          }
        : null,
    });
  }
  return linhas.sort(
    (x, y) => (y.maiorDesvioPct ?? -1) - (x.maiorDesvioPct ?? -1) || x.placa.localeCompare(y.placa),
  );
}

export function resumir(linhas: LinhaConciliacao[]) {
  const soma = (f: (l: LinhaConciliacao) => number) => linhas.reduce((t, l) => t + f(l), 0);
  return {
    veiculosComDados: linhas.filter((l) => l.status !== 'dados_insuficientes').length,
    veiculosComDesvio: linhas.filter((l) => l.status === 'divergente' && !l.aprovacao).length,
    aprovados: linhas.filter((l) => l.status === 'divergente' && l.aprovacao).length,
    kmRastreado: soma((l) => l.kmRastreado ?? 0),
    kmFaturado: soma((l) => l.kmFaturado ?? 0),
    /** Km rastreado além do faturado, só nos veículos que têm OS de serviço no mês. */
    kmSemOs: soma((l) =>
      l.kmFaturado !== null && l.kmRastreado !== null
        ? Math.max(0, l.kmRastreado - l.kmFaturado)
        : 0,
    ),
  };
}

/** Fontes do rastreador presentes no mês e a importação mais recente de cada uma. */
export function fontesRastreador(d: DadosConciliacao) {
  const fontes = new Map<string, Date | null>();
  for (const r of d.rastreado) {
    for (const f of r.fontes) {
      const atual = fontes.get(f) ?? null;
      if (!atual || (r.importadoEm && r.importadoEm > atual)) fontes.set(f, r.importadoEm);
    }
  }
  return [...fontes]
    .map(([fonte, importadoEm]) => ({ fonte, importadoEm }))
    .sort((a, b) => a.fonte.localeCompare(b.fonte));
}

@Injectable()
export class ConciliacaoService {
  constructor(
    private readonly repo: ConciliacaoRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(f: FiltrosConciliacao, usuario: Autenticado, agora = new Date()) {
    const mes = f.mes ?? mesCuiaba(agora);
    const restricao = restringir(
      { filialId: f.filialId, departamentoId: f.departamentoId },
      escopoDaSessao(usuario),
    );
    const veiculos = await this.repo.veiculos(restricao);
    const dados = await this.repo.dados(
      mes,
      veiculos.map((v) => v.id),
    );
    const linhas = montarLinhas(veiculos, dados, f.toleranciaPct);
    return {
      mes,
      toleranciaPct: f.toleranciaPct,
      resumo: resumir(linhas),
      fontes: fontesRastreador(dados),
      linhas,
    };
  }

  /** Aprova o desvio de um veículo no mês (R10), com justificativa e auditoria. */
  async aprovar(d: AprovarConciliacao, usuario: Autenticado, agora = new Date()) {
    const restricao = restringir({}, escopoDaSessao(usuario));
    const veiculo = (await this.repo.veiculos(restricao)).find((v) => v.id === d.veiculoId);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    const [linha] = montarLinhas(
      [veiculo],
      await this.repo.dados(d.mes, [veiculo.id]),
      d.toleranciaPct,
    );
    if (!linha || linha.status !== 'divergente') {
      throw new ConflictException('Não há desvio acima da tolerância para aprovar neste mês.');
    }
    const ator = atorId(usuario);
    const aprovacao = await this.repo.aprovar(
      {
        veiculoId: veiculo.id,
        mes: d.mes,
        kmAbastecido: linha.kmAbastecido,
        kmRastreado: linha.kmRastreado,
        kmFaturado: linha.kmFaturado,
        maiorDesvioPct: linha.maiorDesvioPct,
        justificativa: d.justificativa,
        aprovadoPor: ator,
        aprovadoEm: agora,
      },
      agora,
    );
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'conciliacao.aprovada',
      entidade: 'veiculo',
      entidadeId: veiculo.id,
      dados: {
        mes: d.mes,
        placa: veiculo.placa,
        toleranciaPct: d.toleranciaPct,
        antes: linha.aprovacao,
        depois: aprovacao,
      },
    });
    return aprovacao;
  }
}
