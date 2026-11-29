import { createHash } from 'node:crypto';
import { restringir } from '@frota/auth';
import { mesCuiaba, type OrcamentoCategoria } from '@frota/domain';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { FechamentosRepositorio } from './fechamentos.repositorio';
import type {
  Fechar,
  FilialFechamento,
  FiltrosFechamento,
  OrcamentoFilial,
  Pendencia,
  PrimeFilial,
  Reabrir,
  RegistroFechamento,
  SituacaoFechamento,
} from './fechamentos.schema';

const CATEGORIAS: Record<OrcamentoCategoria, string> = {
  combustivel_gasolina: 'gasolina',
  combustivel_etanol: 'etanol',
  combustivel_diesel: 'diesel',
  oleo_lubrificantes: 'óleo e lubrificantes',
  arla: 'Arla',
  locacao_automovel: 'locação de automóvel',
  locacao_caminhao: 'locação de caminhão',
  locacao_manutencao_multa: 'manutenção e multa da locadora',
  rastreador: 'rastreador',
  manutencao_frota: 'manutenção da frota',
};
const FECHADO: readonly SituacaoFechamento[] = ['assinado', 'enviado'];
const arred = (n: number) => Math.round(n * 100) / 100;
const moeda = (n: number) =>
  n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });

/** Mês anterior ao corrente em Cuiabá (AAAA-MM): o que costuma estar em fechamento. */
export function mesAnterior(agora: Date): string {
  const [a, m] = mesCuiaba(agora).split('-').map(Number) as [number, number];
  return new Date(Date.UTC(a, m - 2, 1)).toISOString().slice(0, 7);
}

export interface Apuracao {
  totalPrime: number;
  totalFaturas: number;
  totalNotas: number;
  abastecimentos: number;
  pendencias: Pendencia[];
  temDados: boolean;
}

/** Totais do mês de uma filial e o que falta para fechar. */
export function apurar(prime: PrimeFilial | undefined, orcamento: OrcamentoFilial[]): Apuracao {
  const totalPrime = arred(prime?.valor ?? 0);
  const soma = (origem: OrcamentoFilial['origem']) =>
    arred(orcamento.filter((o) => o.origem === origem).reduce((t, o) => t + (o.realizado ?? 0), 0));
  const pendencias: Pendencia[] = [];
  for (const o of orcamento) {
    if (o.previsto <= 0 || o.realizado !== null || o.origem === 'cartao_prime') continue;
    const quem = o.origem === 'locadora' ? 'Fatura da locadora' : 'Nota do financeiro local';
    pendencias.push({
      tipo: o.origem === 'locadora' ? 'falta_fatura' : 'falta_nota',
      descricao: `${quem} sem valor: ${o.area} · ${CATEGORIAS[o.categoria]}`,
      valor: o.previsto,
    });
  }
  const cartao = orcamento.filter((o) => o.origem === 'cartao_prime' && o.realizado !== null);
  if (cartao.length > 0) {
    const noOrcamento = soma('cartao_prime');
    const diferenca = arred(noOrcamento - totalPrime);
    if (Math.abs(diferenca) > Math.max(1, totalPrime * 0.01)) {
      pendencias.push({
        tipo: 'prime_divergente',
        descricao: `Combustível no orçamento (${moeda(noOrcamento)}) diferente do Prime (${moeda(totalPrime)})`,
        valor: diferenca,
      });
    }
  }
  return {
    totalPrime,
    totalFaturas: soma('locadora'),
    totalNotas: soma('financeiro_local'),
    abastecimentos: prime?.abastecimentos ?? 0,
    pendencias,
    temDados: (prime?.abastecimentos ?? 0) > 0 || orcamento.length > 0,
  };
}

/** JSON com as chaves em ordem (o jsonb do Postgres reordena): mesmo conteúdo, mesmo hash. */
export function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(',')}]`;
  if (valor instanceof Date) return JSON.stringify(valor.toISOString());
  if (valor && typeof valor === 'object') {
    const pares = Object.entries(valor)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => `${JSON.stringify(k)}:${jsonCanonico(v)}`);
    return `{${pares.join(',')}}`;
  }
  return JSON.stringify(valor ?? null);
}

/** SHA-256 do pacote do mês: totais, pendências, quem assinou e quando. Sem dado pessoal. */
export function hashPacote(
  r: Pick<
    RegistroFechamento,
    | 'mes'
    | 'filialId'
    | 'totalPrime'
    | 'totalFaturas'
    | 'totalNotas'
    | 'divergencias'
    | 'assinadoPor'
    | 'assinadoEm'
  >,
): string {
  return createHash('sha256')
    .update(
      jsonCanonico({
        mes: r.mes,
        filialId: r.filialId,
        totalPrime: r.totalPrime,
        totalFaturas: r.totalFaturas,
        totalNotas: r.totalNotas,
        divergencias: r.divergencias,
        assinadoPor: r.assinadoPor,
        assinadoEm: r.assinadoEm,
      }),
    )
    .digest('hex');
}

export interface LinhaFechamento {
  filialId: string;
  filial: string;
  nome: string;
  empresa: string | null;
  situacao: SituacaoFechamento;
  /** Fechado: congelado no fechamento; aberto: apurado agora. */
  totalPrime: number;
  totalFaturas: number;
  totalNotas: number;
  total: number;
  abastecimentos: number;
  pendencias: Pendencia[];
  sha256: string | null;
  /** O SHA-256 gravado bate com os totais gravados (null enquanto aberto). */
  hashConfere: boolean | null;
  assinadoPor: string | null;
  assinadoEm: Date | null;
  reaberto: boolean;
}

export function montarLinha(
  f: FilialFechamento,
  a: Apuracao,
  r: RegistroFechamento | undefined,
): LinhaFechamento {
  const fechado = !!r && FECHADO.includes(r.situacao);
  const totais = fechado
    ? {
        totalPrime: r.totalPrime ?? 0,
        totalFaturas: r.totalFaturas ?? 0,
        totalNotas: r.totalNotas ?? 0,
        pendencias: r.divergencias,
      }
    : a;
  const situacao: SituacaoFechamento = r
    ? r.situacao
    : a.pendencias.length > 0
      ? 'em_revisao'
      : a.temDados
        ? 'pronto'
        : 'coletando';
  return {
    filialId: f.id,
    filial: f.cidade,
    nome: f.nome,
    empresa: f.empresa,
    situacao,
    totalPrime: totais.totalPrime,
    totalFaturas: totais.totalFaturas,
    totalNotas: totais.totalNotas,
    total: arred(totais.totalPrime + totais.totalFaturas + totais.totalNotas),
    abastecimentos: a.abastecimentos,
    pendencias: totais.pendencias,
    sha256: fechado ? r.sha256 : null,
    hashConfere: fechado && r.sha256 ? hashPacote(r) === r.sha256 : null,
    assinadoPor: fechado ? r.assinadoPor : null,
    assinadoEm: fechado ? r.assinadoEm : null,
    reaberto: !!r && !fechado,
  };
}

@Injectable()
export class FechamentosService {
  constructor(
    private readonly repo: FechamentosRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(f: FiltrosFechamento, usuario: Autenticado, agora = new Date()) {
    const mes = f.mes ?? mesAnterior(agora);
    const filiais = await this.repo.filiais(restringir({}, escopoDaSessao(usuario)));
    const linhas = await this.linhas(mes, filiais);
    const porSituacao = Object.fromEntries(
      (['coletando', 'em_revisao', 'pronto', 'assinado', 'enviado'] as const).map((s) => [
        s,
        linhas.filter((l) => l.situacao === s).length,
      ]),
    ) as Record<SituacaoFechamento, number>;
    return {
      mes,
      resumo: {
        filiais: linhas.length,
        porSituacao,
        pendencias: linhas.reduce((t, l) => t + l.pendencias.length, 0),
        total: arred(linhas.reduce((t, l) => t + l.total, 0)),
      },
      filiais: linhas,
    };
  }

  async fechar(d: Fechar, usuario: Autenticado, agora = new Date()) {
    const { filial, linha, registro } = await this.carregar(d.mes, d.filialId, usuario);
    if (registro && FECHADO.includes(registro.situacao)) {
      throw new ConflictException('O mês já está fechado para esta filial.');
    }
    if (linha.abastecimentos === 0 && linha.total === 0 && linha.pendencias.length === 0) {
      throw new ConflictException('Sem dados no mês para fechar esta filial.');
    }
    if (linha.pendencias.length > 0 && !d.justificativa) {
      throw new ConflictException(
        `Há ${linha.pendencias.length} pendência(s). Informe a justificativa para fechar assim mesmo.`,
      );
    }
    const ator = atorId(usuario);
    const base = {
      mes: d.mes,
      filialId: filial.id,
      totalPrime: linha.totalPrime,
      totalFaturas: linha.totalFaturas,
      totalNotas: linha.totalNotas,
      divergencias: linha.pendencias,
      assinadoPor: ator,
      assinadoEm: agora,
    };
    const salvo = await this.repo.salvar(
      { ...base, situacao: 'assinado', sha256: hashPacote(base) },
      agora,
    );
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'fechamento.fechado',
      entidade: 'fechamento_mensal',
      entidadeId: salvo.id,
      dados: {
        mes: d.mes,
        filialId: filial.id,
        filial: filial.cidade,
        totais: {
          prime: linha.totalPrime,
          faturas: linha.totalFaturas,
          notas: linha.totalNotas,
        },
        pendencias: linha.pendencias.length,
        justificativa: d.justificativa ?? null,
        sha256: salvo.sha256,
      },
    });
    return montarLinha(filial, await this.apuracao(d.mes, filial.id), salvo);
  }

  async reabrir(d: Reabrir, usuario: Autenticado, agora = new Date()) {
    const { filial, registro } = await this.carregar(d.mes, d.filialId, usuario);
    if (!registro || !FECHADO.includes(registro.situacao)) {
      throw new ConflictException('O mês não está fechado para esta filial.');
    }
    if (registro.situacao === 'enviado') {
      throw new ConflictException('O pacote já foi enviado; não dá para reabrir.');
    }
    const salvo = await this.repo.salvar(
      {
        mes: d.mes,
        filialId: filial.id,
        situacao: 'em_revisao',
        totalPrime: registro.totalPrime,
        totalFaturas: registro.totalFaturas,
        totalNotas: registro.totalNotas,
        divergencias: registro.divergencias,
        sha256: null,
        assinadoPor: null,
        assinadoEm: null,
      },
      agora,
    );
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'fechamento.reaberto',
      entidade: 'fechamento_mensal',
      entidadeId: salvo.id,
      dados: {
        mes: d.mes,
        filialId: filial.id,
        filial: filial.cidade,
        motivo: d.motivo,
        antes: {
          situacao: registro.situacao,
          assinadoPor: registro.assinadoPor,
          assinadoEm: registro.assinadoEm,
          sha256: registro.sha256,
        },
      },
    });
    return montarLinha(filial, await this.apuracao(d.mes, filial.id), salvo);
  }

  private async linhas(mes: string, filiais: FilialFechamento[]) {
    const ids = filiais.map((f) => f.id);
    const [prime, orcamento, registros] = await Promise.all([
      this.repo.prime(mes, ids),
      this.repo.orcamento(mes, ids),
      this.repo.registros(mes, ids),
    ]);
    return filiais.map((f) =>
      montarLinha(
        f,
        apurar(
          prime.find((p) => p.filialId === f.id),
          orcamento.filter((o) => o.filialId === f.id),
        ),
        registros.find((r) => r.filialId === f.id),
      ),
    );
  }

  private async apuracao(mes: string, filialId: string) {
    const [prime, orcamento] = await Promise.all([
      this.repo.prime(mes, [filialId]),
      this.repo.orcamento(mes, [filialId]),
    ]);
    return apurar(prime[0], orcamento);
  }

  /** Filial na área da sessão (fora dela = 404), apuração e registro do mês. */
  private async carregar(mes: string, filialId: string, usuario: Autenticado) {
    const [filial] = await this.repo.filiais(restringir({ filialId }, escopoDaSessao(usuario)));
    if (!filial) throw new NotFoundException('Filial não encontrada.');
    const [registros, apuracao] = await Promise.all([
      this.repo.registros(mes, [filial.id]),
      this.apuracao(mes, filial.id),
    ]);
    const registro = registros[0];
    return { filial, registro, linha: montarLinha(filial, apuracao, registro) };
  }
}
