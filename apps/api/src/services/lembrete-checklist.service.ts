import type { AgenteClient } from '../lib/agente.client';
import type { AuditoriaService } from '../core/auditoria.service';
import type { ChecklistPendenteRepository } from '../repositories/checklist-pendente.repository';

/** Cuiabá: UTC-4, sem horário de verão. */
const FUSO_MT_MS = -4 * 3600 * 1000;
const DIA_MS = 24 * 3600 * 1000;

/** Segunda-feira da semana de `agora` no horário de Cuiabá, como AAAA-MM-DD. */
export function inicioDaSemana(agora: Date): string {
  const local = new Date(agora.getTime() + FUSO_MT_MS); // campos UTC = relógio de Cuiabá
  const desdeSegunda = (local.getUTCDay() + 6) % 7;
  return new Date(local.getTime() - desdeSegunda * DIA_MS).toISOString().slice(0, 10);
}

export interface ResumoLembretes {
  semanaInicio: string;
  pendentes: number;
  aceitos: number;
  ignorados: number;
}

/**
 * Lembrete diário do checklist semanal: quem ainda não enviou o checklist desta semana
 * recebe a cobrança pelo agente de WhatsApp. Rodado por `pnpm lembretes:checklist`.
 */
export class LembreteChecklistService {
  constructor(
    private readonly pendentes: Pick<ChecklistPendenteRepository, 'listarSemChecklistNaSemana'>,
    private readonly agente: Pick<AgenteClient, 'enviarLembretesChecklist'>,
    private readonly auditoria: Pick<AuditoriaService, 'registrar'>,
    private readonly log: Pick<Console, 'error'> = console,
  ) {}

  async executar(agora: Date = new Date()): Promise<ResumoLembretes> {
    const semanaInicio = inicioDaSemana(agora);
    const lista = await this.pendentes.listarSemChecklistNaSemana(
      new Date(`${semanaInicio}T00:00:00-04:00`),
    );
    const { aceitos, ignorados } = lista.length
      ? await this.agente.enviarLembretesChecklist(semanaInicio, lista)
      : { aceitos: 0, ignorados: 0 };
    const resumo = { semanaInicio, pendentes: lista.length, aceitos, ignorados };
    await this.auditar(resumo);
    return resumo;
  }

  /** Só contagens (LGPD). Falha aqui vai para o log e não derruba o job (ADR 0005). */
  private async auditar({ semanaInicio, ...contagens }: ResumoLembretes): Promise<void> {
    try {
      await this.auditoria.registrar({
        atorId: 'sistema',
        acao: 'checklist.lembrete_disparado',
        entidade: 'checklist',
        entidadeId: semanaInicio,
        origem: 'sistema',
        dados: contagens,
      });
    } catch (erro) {
      this.log.error('audit_log falhou para checklist.lembrete_disparado:', (erro as Error).name);
    }
  }
}
