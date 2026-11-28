/** Condutor que ainda não enviou o checklist semanal. Telefone é dado pessoal: não logar. */
export interface CondutorPendente {
  /** DDI+DDD+número, só dígitos. */
  telefone: string;
  placa: string;
  ultimoChecklistEm: Date | null;
}

/**
 * Dados SIMULADOS: mesmas pessoas e placas do mock do agente
 * (apps/agent/agent/backend/dados_simulados.json), para a demo ponta a ponta funcionar.
 */
const PENDENTES_SIMULADOS: readonly CondutorPendente[] = [
  {
    telefone: '5566999990001',
    placa: 'RQX1A23',
    ultimoChecklistEm: new Date('2026-11-20T15:00:00Z'),
  },
  { telefone: '5566999990002', placa: 'SBR2C34', ultimoChecklistEm: null },
];

export class ChecklistPendenteRepository {
  // TODO(F03): trocar pelo Prisma quando o checklist semanal existir: veículos ativos com
  // condutor e sem checklist com realizado_em >= inicioSemana (telefone vem do cadastro único).
  listarSemChecklistNaSemana(_inicioSemana: Date): Promise<CondutorPendente[]> {
    return Promise.resolve(PENDENTES_SIMULADOS.map((p) => ({ ...p })));
  }
}
