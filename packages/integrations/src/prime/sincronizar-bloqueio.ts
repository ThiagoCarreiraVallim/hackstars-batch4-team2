// F04 de ponta a ponta: lê o estado no Prime, aplica a regra do domínio e bloqueia/libera.
import {
  decidirBloqueioAbastecimento,
  type DecisaoBloqueio,
  type EstadoBloqueio,
  type PoliticaChecklist,
} from '@frota/domain';
import type { PrimeClient } from './prime.schema';

/** Prefixo que identifica bloqueios feitos por esta regra (para nunca soltar bloqueio manual). */
export const MOTIVO_CHECKLIST_PREFIXO = '[checklist]';

export async function sincronizarBloqueioPorChecklist(entrada: {
  prime: PrimeClient;
  placa: string;
  ultimoChecklistEm: Date | null;
  agora: Date;
  politica?: PoliticaChecklist;
}): Promise<DecisaoBloqueio> {
  const { prime, placa } = entrada;
  const status = await prime.consultarBloqueio(placa);
  const estado: EstadoBloqueio = !status.bloqueado
    ? 'livre'
    : status.motivo?.startsWith(MOTIVO_CHECKLIST_PREFIXO)
      ? 'bloqueado_checklist'
      : 'bloqueado_outro_motivo';

  const decisao = decidirBloqueioAbastecimento({ ...entrada, estado });
  if (decisao.acao === 'bloquear') {
    await prime.bloquearAbastecimento(placa, `${MOTIVO_CHECKLIST_PREFIXO} ${decisao.motivo}`);
  } else if (decisao.acao === 'liberar') {
    await prime.liberarAbastecimento(placa);
  }
  return decisao;
}
