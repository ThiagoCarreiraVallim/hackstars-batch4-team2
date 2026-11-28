import { situacaoRevisao, situacaoVencimento } from '@frota/domain';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { dataIso } from '../comum/consulta';
import { AuditoriaService } from '../core/auditoria.service';
import { diferencas } from '../veiculos/veiculos.service';
import { ManutencaoRepositorio } from './manutencao.repositorio';
import type {
  AtualizarManutencao,
  AtualizarOrdem,
  AtualizarRevisao,
  CriarManutencao,
  CriarOrdem,
  CriarRevisao,
  FiltrosManutencoes,
  FiltrosOrdens,
  FiltrosRevisoes,
  ManutencaoLinha,
  ManutencaoResposta,
  OrdemLinha,
  OrdemResposta,
  RevisaoLinha,
  RevisaoResposta,
} from './manutencao.schema';

const FECHADAS = new Set(['concluida', 'cancelada']);

@Injectable()
export class ManutencaoService {
  constructor(
    private readonly repo: ManutencaoRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  private ordem(o: OrdemLinha, agora: Date): OrdemResposta {
    return {
      ...o,
      prazo: dataIso(o.prazo),
      prazoSituacao:
        o.prazo && !FECHADAS.has(o.situacao) ? situacaoVencimento(o.prazo, agora, 3) : null,
    };
  }

  private manutencao(m: ManutencaoLinha): ManutencaoResposta {
    return { ...m, data: dataIso(m.data)! };
  }

  private revisao(
    r: RevisaoLinha,
    agora: Date,
    f?: Pick<FiltrosRevisoes, 'diasAlerta' | 'kmAlerta'>,
  ): RevisaoResposta {
    const { filialId: _filial, ...resto } = r;
    return {
      ...resto,
      dataPrevista: dataIso(r.dataPrevista),
      vencimento: situacaoRevisao(r, agora, { diasAlerta: f?.diasAlerta, kmAlerta: f?.kmAlerta }),
    };
  }

  private async exigirVeiculo(id: string | null | undefined) {
    if (!id) return null;
    const v = await this.repo.veiculo(id);
    if (!v) throw new BadRequestException('veiculo_id não existe.');
    return v;
  }

  private async auditar(
    atorId: string,
    acao: string,
    entidade: string,
    entidadeId: string,
    dados: unknown,
  ) {
    await this.auditoria.registrar({ atorId, acao, entidade, entidadeId, dados });
  }

  // --- ordens de serviço ---------------------------------------------------------------

  async ordens(f: FiltrosOrdens, agora = new Date()) {
    return (await this.repo.ordens(f)).map((o) => this.ordem(o, agora));
  }

  async ordemDetalhe(id: string, agora = new Date()) {
    const o = await this.repo.ordemPorId(id);
    if (!o) throw new NotFoundException('Ordem de serviço não encontrada.');
    return this.ordem(o, agora);
  }

  async criarOrdem(dados: CriarOrdem, atorId: string, agora = new Date()) {
    const veiculo = await this.exigirVeiculo(dados.veiculoId);
    const o = await this.repo.criarOrdem(
      { ...dados, filialId: dados.filialId ?? veiculo?.filialId ?? null },
      atorId,
      agora,
    );
    await this.auditar(atorId, 'ordem_servico.criada', 'ordem_servico', o.id, { depois: o });
    return this.ordem(o, agora);
  }

  async atualizarOrdem(id: string, dados: AtualizarOrdem, atorId: string, agora = new Date()) {
    const antes = await this.repo.ordemPorId(id);
    if (!antes) throw new NotFoundException('Ordem de serviço não encontrada.');
    await this.exigirVeiculo(dados.veiculoId);
    const concluindo = dados.situacao === 'concluida' && antes.situacao !== 'concluida';
    const depois = await this.repo.atualizarOrdem(
      id,
      { ...dados, ...(concluindo && { concluidaEm: agora }) } as AtualizarOrdem,
      agora,
    );
    if (!depois) throw new NotFoundException('Ordem de serviço não encontrada.');
    await this.auditar(atorId, 'ordem_servico.atualizada', 'ordem_servico', id, {
      mudancas: diferencas(antes, depois),
    });
    return this.ordem(depois, agora);
  }

  // --- manutenções ---------------------------------------------------------------------

  async manutencoes(f: FiltrosManutencoes) {
    return (await this.repo.manutencoes(f)).map((m) => this.manutencao(m));
  }

  async manutencaoDetalhe(id: string) {
    const m = await this.repo.manutencaoPorId(id);
    if (!m) throw new NotFoundException('Manutenção não encontrada.');
    return this.manutencao(m);
  }

  async criarManutencao(dados: CriarManutencao, atorId: string, agora = new Date()) {
    await this.exigirVeiculo(dados.veiculoId);
    if (dados.revisaoProgramadaId) {
      const r = await this.repo.revisaoPorId(dados.revisaoProgramadaId);
      if (!r || r.veiculoId !== dados.veiculoId) {
        throw new BadRequestException('revisao_programada_id não é deste veículo.');
      }
    }
    const m = await this.repo.criarManutencao(dados, agora);
    await this.auditar(atorId, 'manutencao.criada', 'manutencao', m.id, {
      depois: m,
      revisaoProgramadaId: dados.revisaoProgramadaId ?? null,
    });
    return this.manutencao(m);
  }

  async atualizarManutencao(
    id: string,
    dados: AtualizarManutencao,
    atorId: string,
    agora = new Date(),
  ) {
    const antes = await this.repo.manutencaoPorId(id);
    if (!antes) throw new NotFoundException('Manutenção não encontrada.');
    const depois = await this.repo.atualizarManutencao(id, dados, agora);
    if (!depois) throw new NotFoundException('Manutenção não encontrada.');
    await this.auditar(atorId, 'manutencao.atualizada', 'manutencao', id, {
      mudancas: diferencas(antes, depois),
    });
    return this.manutencao(depois);
  }

  // --- revisões programadas ------------------------------------------------------------

  async revisoes({ limite, offset, ...f }: FiltrosRevisoes, agora = new Date()) {
    const todas = (await this.repo.revisoes(f)).map((r) => this.revisao(r, agora, f));
    const filtradas = todas.filter((r) => {
      const s = r.vencimento.situacao;
      switch (f.vencimento) {
        case 'alerta':
          return s === 'vencido' || s === 'vencendo';
        case undefined:
          return true;
        default:
          return s === f.vencimento;
      }
    });
    return filtradas.slice(offset, offset + limite);
  }

  async revisaoDetalhe(id: string, agora = new Date()) {
    const r = await this.repo.revisaoPorId(id);
    if (!r) throw new NotFoundException('Revisão programada não encontrada.');
    return this.revisao(r, agora);
  }

  async criarRevisao(dados: CriarRevisao, atorId: string, agora = new Date()) {
    await this.exigirVeiculo(dados.veiculoId);
    const r = await this.repo.criarRevisao(dados, agora);
    await this.auditar(atorId, 'revisao_programada.criada', 'revisao_programada', r.id, {
      depois: r,
    });
    return this.revisao(r, agora);
  }

  async atualizarRevisao(id: string, dados: AtualizarRevisao, atorId: string, agora = new Date()) {
    const antes = await this.repo.revisaoPorId(id);
    if (!antes) throw new NotFoundException('Revisão programada não encontrada.');
    const depois = await this.repo.atualizarRevisao(id, dados, agora);
    if (!depois) throw new NotFoundException('Revisão programada não encontrada.');
    await this.auditar(atorId, 'revisao_programada.atualizada', 'revisao_programada', id, {
      mudancas: diferencas(antes, depois),
    });
    return this.revisao(depois, agora);
  }
}
