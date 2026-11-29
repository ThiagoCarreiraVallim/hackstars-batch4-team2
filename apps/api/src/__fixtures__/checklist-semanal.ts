// Dublês do checklist semanal: repositório em memória (lê os checklists do
// ChecklistsRepositorioFalso), agente falso e montagem do service. Dados SIMULADOS.
import { vi } from 'vitest';
import type { AuditoriaService } from '../core/auditoria.service';
import {
  ChecklistSemanalRepositorio,
  type AvisoReservado,
  type FiltroVeiculosSemana,
  type PessoaAprovadora,
  type ResultadoTrava,
  type VeiculoSemana,
} from '../checklists/semanal/checklist-semanal.repositorio';
import {
  ChecklistSemanalService,
  type AgenteNotificacoes,
  type OpcoesSemanal,
} from '../checklists/semanal/checklist-semanal.service';
import type { PessoaAviso } from '../checklists/semanal/destinatarios';
import type { PortaEscopo } from '../checklists/semanal/escopo';
import { PESSOAS } from './cenario';
import { ChecklistsRepositorioFalso } from './checklists';
import { FILIAL_SINOP } from './veiculos';

export const GESTORA = { pessoaId: PESSOAS.ana, nome: 'Gestora Simulada' };
export const DEPARTAMENTO_SERVICOS = '7d000000-0000-4000-8000-000000000001';

export class ChecklistSemanalRepositorioFalso extends ChecklistSemanalRepositorio {
  /** Usuários por veículo (padrão: nenhum). */
  readonly usuarios = new Map<string, PessoaAviso[]>();
  readonly gestoresPorFilial = new Map<string, PessoaAviso[]>([[FILIAL_SINOP, [GESTORA]]]);
  readonly fones = new Map<string, string>();
  readonly pessoas = new Map<string, PessoaAprovadora>();
  readonly avisos = new Set<string>();
  readonly fotosRefazer = new Map<string, string[]>();
  ocupado = false;

  constructor(readonly checklists: ChecklistsRepositorioFalso) {
    super();
  }

  async veiculos(f: FiltroVeiculosSemana, desde: Date): Promise<VeiculoSemana[]> {
    const lista: VeiculoSemana[] = [];
    for (const v of this.checklists.veiculos) {
      const usuarios = this.usuarios.get(v.id) ?? [];
      if (f.veiculoId && f.veiculoId !== v.id) continue;
      if (f.filialIds && !f.filialIds.includes(v.filialId)) continue;
      if (f.departamentoIds && !(v.departamentoId && f.departamentoIds.includes(v.departamentoId)))
        continue;
      if (f.usuarioPessoaId && !usuarios.some((u) => u.pessoaId === f.usuarioPessoaId)) continue;
      const h = await this.checklists.historicoSemanal(v.id, desde);
      const doVeiculo = this.checklists.linhas.filter((c) => c.veiculoId === v.id);
      const ultimo = doVeiculo.filter((c) => c.prazoSituacao !== 'recusado').at(-1);
      const recusado = doVeiculo.filter((c) => c.prazoSituacao === 'recusado').at(-1);
      const refeito = ultimo && recusado && doVeiculo.indexOf(ultimo) > doVeiculo.indexOf(recusado);
      lista.push({
        id: v.id,
        placa: v.placa,
        modelo: 'Modelo Simulado',
        departamento: v.departamentoId ? 'Serviços' : null,
        departamentoId: v.departamentoId,
        filialId: v.filialId,
        cartaoStatus: v.cartaoStatus,
        cartaoMotivo: v.cartaoMotivo,
        usuarios,
        entreguesEm: h.entreguesEm,
        pendente: h.pendente ?? null,
        ultimoChecklistId: ultimo?.id ?? null,
        fotosRefazer: this.fotosRefazer.get(v.id) ?? [],
        recusa:
          recusado && !refeito
            ? {
                checklistId: recusado.id,
                motivo: recusado.motivoRecusa ?? '',
                recusadoEm: recusado.recusadoEm!,
              }
            : null,
      });
    }
    return lista;
  }

  async pendentesVencidos(agora: Date) {
    return this.checklists.linhas
      .filter((c) => c.prazoSituacao === 'em_aprovacao' && c.aprovacaoAte! <= agora)
      .map((c) => ({ checklistId: c.id, veiculoId: c.veiculoId }));
  }

  async gestores(filialId: string) {
    return this.gestoresPorFilial.get(filialId) ?? [];
  }

  async telefones(ids: string[]) {
    return new Map([...this.fones].filter(([id]) => ids.includes(id)));
  }

  async pessoa(id: string) {
    return this.pessoas.get(id) ?? null;
  }

  async reservarAvisos(avisos: AvisoReservado[]) {
    const novos = avisos.filter((a) => !this.avisos.has(a.idEvento)).map((a) => a.idEvento);
    novos.forEach((id) => this.avisos.add(id));
    return novos;
  }

  async desfazerAvisos(ids: string[]) {
    ids.forEach((id) => this.avisos.delete(id));
  }

  async comTrava<T>(fn: () => Promise<T>): Promise<ResultadoTrava<T>> {
    if (this.ocupado) return { executou: false };
    this.ocupado = true;
    try {
      return { executou: true, valor: await fn() };
    } finally {
      this.ocupado = false;
    }
  }
}

export function agenteFalso(configurado = true) {
  return {
    configurado,
    enviarNotificacoes: vi.fn().mockResolvedValue({ aceitos: 1, ignorados: 0 }),
  } satisfies AgenteNotificacoes;
}

export interface MontagemSemanal {
  checklists: ChecklistsRepositorioFalso;
  repo: ChecklistSemanalRepositorioFalso;
  agente: ReturnType<typeof agenteFalso>;
  registrar: ReturnType<typeof vi.fn>;
  servico: ChecklistSemanalService;
}

/** Escopo sem restrição (gestão de frota): o teste de setor passa um dublê que restringe. */
const SEM_RESTRICAO: PortaEscopo = {
  escopoDaSessao: () => ({}),
  departamentosDoGestor: () => Promise.resolve(undefined),
};

export function montarSemanal(
  opcoes: {
    prime?: unknown;
    agente?: ReturnType<typeof agenteFalso>;
    escopo?: PortaEscopo;
    politica?: Partial<OpcoesSemanal>;
    checklists?: ChecklistsRepositorioFalso;
    registrar?: ReturnType<typeof vi.fn>;
  } = {},
): MontagemSemanal {
  const checklists = opcoes.checklists ?? new ChecklistsRepositorioFalso();
  const repo = new ChecklistSemanalRepositorioFalso(checklists);
  const agente = opcoes.agente ?? agenteFalso();
  const registrar = opcoes.registrar ?? vi.fn().mockResolvedValue(undefined);
  const servico = new ChecklistSemanalService(
    repo,
    checklists,
    { registrar } as unknown as AuditoriaService,
    (opcoes.prime ?? null) as never,
    agente,
    { tickIntervaloS: 0, ...opcoes.politica },
    opcoes.escopo ?? SEM_RESTRICAO,
  );
  return { checklists, repo, agente, registrar, servico };
}
