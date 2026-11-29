// Porta do empréstimo para o checklist (F01, #45). O checklist de saída e o de devolução são
// checklists normais do veículo: gravados por `ChecklistsService.registrar` (fotos com SHA-256
// no storage, R5) e por isso contam como o semanal (C2). O bloqueio do pedido usa a
// `situacaoChecklistSemanal` (C2) e, de reserva, o cartão/situação do veículo.
import type { PerguntaEmprestimo } from '@frota/domain';
import { Injectable, Logger } from '@nestjs/common';
import { SERVICO } from '../auth/usuario-atual';
import { ChecklistModelosRepositorio } from '../checklists/checklist-modelos.repositorio';
import { ChecklistsService } from '../checklists/checklists.service';
import { ChecklistSemanalService } from '../checklists/semanal/checklist-semanal.service';
import { desembrulhar } from '../comum/idempotencia.interceptor';
import type { ChecklistEmprestimo } from './emprestimos.schema';
import type { VeiculoEmprestimo } from './emprestimos.repositorio';

export interface FotoExigida {
  posicao: string;
  rotulo: string;
  instrucao: string;
  obrigatoria: boolean;
}

export interface ModeloEmprestimo {
  id: string;
  fotos: FotoExigida[];
  perguntas: PerguntaEmprestimo[];
}

export interface ChecklistParaGravar {
  veiculoId: string;
  /** Executor designado (quem fez o checklist). */
  condutorId: string;
  modeloId: string;
  km: number;
  respostas: ChecklistEmprestimo['respostas'];
  observacoes: string | null;
  fotos: ChecklistEmprestimo['fotos'];
}

type VeiculoBloqueio = Pick<VeiculoEmprestimo, 'id' | 'filialId' | 'cartaoStatus' | 'situacao'>;

export abstract class ChecklistsDoEmprestimo {
  /** Modelo obrigatório vigente (fotos ativas e perguntas Sim/Não ativas). */
  abstract modelo(): Promise<ModeloEmprestimo | null>;
  /** Grava o checklist e devolve o id. */
  abstract registrar(dados: ChecklistParaGravar, ator: string, agora: Date): Promise<string>;
  /** Ids dos veículos bloqueados (checklist semanal vencido ou cartão/situação bloqueado). */
  abstract bloqueados(veiculos: VeiculoBloqueio[], agora: Date): Promise<Set<string>>;
}

/** Bloqueio sem o C2: cartão travado ou veículo com situação `bloqueado`. */
export function bloqueadoPeloCadastro(v: Pick<VeiculoBloqueio, 'cartaoStatus' | 'situacao'>) {
  return v.cartaoStatus === 'bloqueado' || v.situacao === 'bloqueado';
}

/** Acima disso, uma leitura da frota inteira sai mais barata que uma por filial. */
const MAX_FILIAIS_POR_LEITURA = 3;

@Injectable()
export class ChecklistsDoEmprestimoNest extends ChecklistsDoEmprestimo {
  private readonly log = new Logger('EmprestimoChecklist');

  constructor(
    private readonly checklists: ChecklistsService,
    private readonly modelos: ChecklistModelosRepositorio,
    private readonly semanal: ChecklistSemanalService,
  ) {
    super();
  }

  async modelo(): Promise<ModeloEmprestimo | null> {
    const m = await this.modelos.vigente();
    if (!m) return null;
    return {
      id: m.id,
      fotos: m.fotos.map(({ posicao, rotulo, instrucao, obrigatoria }) => ({
        posicao,
        rotulo,
        instrucao,
        obrigatoria,
      })),
      perguntas: m.perguntas.map(({ codigo, rotulo, problemaQuando }) => ({
        codigo,
        rotulo,
        problemaQuando,
      })),
    };
  }

  async registrar(d: ChecklistParaGravar, ator: string, agora: Date): Promise<string> {
    const checklist = desembrulhar(
      await this.checklists.registrar(
        {
          veiculoId: d.veiculoId,
          condutorId: d.condutorId,
          modeloId: d.modeloId,
          km: d.km,
          itensNok: [],
          itens: [],
          respostas: d.respostas,
          observacoes: d.observacoes,
          fotos: d.fotos,
          origem: 'pwa',
        },
        ator,
        agora,
      ),
    );
    return checklist.id;
  }

  async bloqueados(veiculos: VeiculoBloqueio[], agora: Date): Promise<Set<string>> {
    const bloqueados = new Set(veiculos.filter(bloqueadoPeloCadastro).map((v) => v.id));
    if (!veiculos.length) return bloqueados;
    const ids = new Set(veiculos.map((v) => v.id));
    const filiais = [...new Set(veiculos.map((v) => v.filialId))];
    try {
      const leituras =
        filiais.length > MAX_FILIAIS_POR_LEITURA
          ? [this.semanal.semana(SERVICO, {}, agora)]
          : filiais.map((filialId) => this.semanal.semana(SERVICO, { filialId }, agora));
      for (const linhas of await Promise.all(leituras))
        for (const l of linhas)
          if (l.status === 'bloqueado' && ids.has(l.veiculoId)) bloqueados.add(l.veiculoId);
    } catch (erro) {
      this.log.warn(`situação semanal indisponível (${(erro as Error).name}): só o cadastro`);
    }
    return bloqueados;
  }
}
