import { restringir } from '@frota/auth';
import { agruparOrcamento, totalizarOrcamento } from '@frota/domain';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Escopo } from '../auth/escopo';
import { mesAtual } from '../comum/consulta';
import { AuditoriaService } from '../core/auditoria.service';
import { diferencas } from '../veiculos/veiculos.service';
import { OrcamentosRepositorio } from './orcamentos.repositorio';
import type {
  AtualizarOrcamento,
  FiltrosOrcamento,
  LinhaOrcamentoResposta,
  ResumoOrcamento,
  SalvarOrcamento,
} from './orcamentos.schema';

const CHAVES: Record<ResumoOrcamento['agrupar'], (l: LinhaOrcamentoResposta) => string> = {
  area: (l) => l.area,
  categoria: (l) => l.categoria,
  area_categoria: (l) => `${l.area}|${l.categoria}`,
  mes: (l) => l.competencia,
  origem: (l) => l.origem,
};

@Injectable()
export class OrcamentosService {
  constructor(
    private readonly repo: OrcamentosRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** `escopo` = área da sessão (C4); filtro fora dela devolve lista vazia. */
  listar(f: FiltrosOrcamento, agora = new Date(), escopo: Escopo = {}) {
    return this.repo.listar({
      ...f,
      ano: f.ano ?? mesAtual(agora).getUTCFullYear(),
      restricao: restringir({ empresaId: f.empresaId, filialId: f.filialId }, escopo),
    });
  }

  /** Previsto × realizado, desvio e % da meta, no total e por agrupamento. */
  async resumo(f: ResumoOrcamento, agora = new Date(), escopo: Escopo = {}) {
    const linhas = await this.listar(f, agora, escopo);
    const grupos = [...agruparOrcamento(linhas, CHAVES[f.agrupar])].map(([chave, total]) => {
      const [a, b] = chave.split('|');
      return {
        chave,
        ...(f.agrupar === 'area_categoria' ? { area: a, categoria: b } : { [f.agrupar]: a }),
        ...total,
      };
    });
    const total = totalizarOrcamento(linhas);
    return {
      ano: f.ano ?? mesAtual(agora).getUTCFullYear(),
      agrupar: f.agrupar,
      total,
      grupos,
      desvios: grupos.filter((g) => g.desvio > 0).sort((x, y) => y.desvio - x.desvio),
    };
  }

  async salvar(dados: SalvarOrcamento, atorId: string, agora = new Date()) {
    const linha = await this.repo.salvar(dados, atorId, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'orcamento.salvo',
      entidade: 'orcamento',
      entidadeId: linha.id,
      dados: { depois: linha },
    });
    return linha;
  }

  async atualizar(id: string, dados: AtualizarOrcamento, atorId: string, agora = new Date()) {
    const antes = await this.repo.porId(id);
    if (!antes) throw new NotFoundException('Linha de orçamento não encontrada.');
    const depois = await this.repo.atualizar(id, dados, atorId, agora);
    if (!depois) throw new NotFoundException('Linha de orçamento não encontrada.');
    await this.auditoria.registrar({
      atorId,
      acao: 'orcamento.atualizado',
      entidade: 'orcamento',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return depois;
  }
}
