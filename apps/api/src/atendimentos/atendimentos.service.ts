import { diaCodigoOs, gerarCodigoOs, proximoSequencialOs } from '@frota/domain';
import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { erroPostgres } from '../comum/pg-erros.filter';
import { AuditoriaService } from '../core/auditoria.service';
import { AtendimentosRepositorio, type MudancaAtendimento } from './atendimentos.repositorio';
import type {
  AtendimentoDetalhe,
  AtendimentoResposta,
  AtualizarAtendimento,
  CriarAtendimento,
  FiltrosAtendimentos,
} from './atendimentos.schema';

const TENTATIVAS_CODIGO = 5;
/** Campos com texto livre (podem citar nome ou placa): a auditoria só marca que mudaram. */
const TEXTO_LIVRE = new Set(['assunto', 'resumo', 'responsavel']);

const codigoDuplicado = (erro: unknown) => {
  const pg = erroPostgres(erro);
  return pg?.code === '23505' && /codigo/i.test(pg.constraint_name ?? '');
};

@Injectable()
export class AtendimentosService {
  constructor(
    private readonly repo: AtendimentosRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosAtendimentos): Promise<AtendimentoResposta[]> {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string): Promise<AtendimentoDetalhe> {
    const atendimento = await this.buscar(id);
    return { ...atendimento, vinculados: await this.repo.vinculados(id) };
  }

  /**
   * Abre a OS com o próximo código do dia (fuso de Cuiabá). Dois pedidos no mesmo instante
   * podem disputar o mesmo número: o UNIQUE do código recusa um e ele tenta o seguinte.
   */
  async abrir(
    dados: CriarAtendimento,
    ator: string,
    agora = new Date(),
  ): Promise<AtendimentoResposta | Repetido<AtendimentoResposta>> {
    const existente = await this.repo.porIdMensagem(dados.idMensagem);
    if (existente) return repetido(existente);

    for (let tentativa = 0; tentativa < TENTATIVAS_CODIGO; tentativa++) {
      const ultimo = await this.repo.ultimoCodigoDoDia(diaCodigoOs(agora));
      const codigo = gerarCodigoOs(agora, proximoSequencialOs(ultimo));
      try {
        const novo = await this.repo.criar({ ...dados, codigo }, agora);
        await this.auditoria.registrar({
          atorId: ator,
          acao: 'atendimento.aberto',
          entidade: 'atendimento',
          entidadeId: novo.id,
          dados: { codigo, canal: novo.canal, veiculoId: novo.veiculoId },
        });
        return novo;
      } catch (erro) {
        if (!codigoDuplicado(erro)) throw erro;
      }
    }
    throw new ConflictException('Não foi possível gerar o código da OS; tente de novo.');
  }

  async atualizar(
    id: string,
    dados: AtualizarAtendimento,
    ator: string,
    agora = new Date(),
  ): Promise<AtendimentoResposta> {
    const antes = await this.buscar(id);
    const mudanca: MudancaAtendimento = { ...dados };
    if (dados.situacao && dados.situacao !== antes.situacao) {
      mudanca.encerradoEm = dados.situacao === 'resolvido' ? agora : null;
    }
    if (Object.keys(mudanca).length === 0) return antes;

    const depois = await this.repo.atualizar(id, mudanca, agora);
    if (!depois) throw new NotFoundException('Atendimento não encontrado.');
    const mudancas: Record<string, unknown> = {};
    for (const campo of Object.keys(dados) as (keyof AtualizarAtendimento)[]) {
      if (antes[campo] === depois[campo]) continue;
      mudancas[campo] = TEXTO_LIVRE.has(campo)
        ? { alterado: true }
        : { antes: antes[campo], depois: depois[campo] };
    }
    if (Object.keys(mudancas).length > 0) {
      await this.auditoria.registrar({
        atorId: ator,
        acao: 'atendimento.atualizado',
        entidade: 'atendimento',
        entidadeId: id,
        dados: { codigo: depois.codigo, mudancas },
      });
    }
    return depois;
  }

  private async buscar(id: string) {
    const atendimento = await this.repo.porId(id);
    if (!atendimento) throw new NotFoundException('Atendimento não encontrado.');
    return atendimento;
  }
}
