// Previsão de manutenção e últimos checklists no Início do /campo.
import { formatarKm } from '../formatar';
import type { AbastecimentoCampo, CampoApi, ChecklistCampo, RevisaoCampo } from './api';
import { formatarDiaIso } from './crlv';

const DIA = 86_400_000;

/** A próxima revisão não realizada: por km (a menor) e, sem km, pela data mais próxima. */
export function proximaRevisao(revisoes: RevisaoCampo[]): RevisaoCampo | null {
  const abertas = revisoes.filter((r) => !r.realizada && (r.kmPrevisto !== null || r.dataPrevista));
  return (
    abertas.sort(
      (a, b) =>
        (a.kmPrevisto ?? Infinity) - (b.kmPrevisto ?? Infinity) ||
        (a.dataPrevista ?? '').localeCompare(b.dataPrevista ?? ''),
    )[0] ?? null
  );
}

/** Média km/dia: (km atual − km do 1º abastecimento dos últimos 30 dias) / dias. */
export function mediaKmDia(
  kmAtual: number,
  abastecimentos: AbastecimentoCampo[],
  agora: Date,
): number | null {
  const desde = agora.getTime() - 30 * DIA;
  const primeiro = abastecimentos
    .filter((a) => a.km !== null && a.ocorridoEm.getTime() >= desde)
    .sort((a, b) => a.ocorridoEm.getTime() - b.ocorridoEm.getTime())[0];
  if (!primeiro) return null;
  const dias = (agora.getTime() - primeiro.ocorridoEm.getTime()) / DIA;
  const km = kmAtual - primeiro.km!;
  return dias >= 1 && km > 0 ? km / dias : null;
}

export function textoManutencao(
  revisao: RevisaoCampo | null,
  kmAtual: number,
  media: number | null,
): string {
  if (!revisao) return 'Nenhuma revisão programada.';
  if (revisao.kmPrevisto !== null) {
    const falta = revisao.kmPrevisto - kmAtual;
    if (falta <= 0)
      return `Revisão prevista aos ${formatarKm(revisao.kmPrevisto)}. Já passou ${formatarKm(-falta)}: agende com a gestão de frota.`;
    const dias = media ? `, cerca de ${Math.max(1, Math.round(falta / media))} dias` : '';
    return `Próxima revisão aos ${formatarKm(revisao.kmPrevisto)}. Faltam ${formatarKm(falta)}${dias}.`;
  }
  return `Prevista para ${formatarDiaIso(revisao.dataPrevista!)}.`;
}

export interface Manutencao {
  descricao: string | null;
  texto: string;
}

export async function carregarManutencao(
  api: Pick<CampoApi, 'revisoes' | 'abastecimentos'>,
  { veiculoId, kmAtual, agora }: { veiculoId: string; kmAtual: number; agora: Date },
): Promise<Manutencao> {
  const desde = new Date(agora.getTime() - 30 * DIA - 4 * 3_600_000).toISOString().slice(0, 10);
  const [revisoes, abastecimentos] = await Promise.all([
    api.revisoes(veiculoId),
    api.abastecimentos({ veiculo_id: veiculoId, desde }),
  ]);
  const revisao = proximaRevisao(revisoes);
  return {
    descricao: revisao?.descricao ?? null,
    texto: textoManutencao(revisao, kmAtual, mediaKmDia(kmAtual, abastecimentos, agora)),
  };
}

/** Badge da revisão do checklist pela gestão (R10). */
export const BADGE_REVISAO: Record<string, { rotulo: string; tom: 'ok' | 'atencao' | 'critico' }> =
  {
    aprovado: { rotulo: 'Feito', tom: 'ok' },
    pendente: { rotulo: 'Em revisão', tom: 'atencao' },
    recusado: { rotulo: 'Recusado', tom: 'critico' },
  };

export const badgeRevisao = (r: ChecklistCampo['revisao']) =>
  BADGE_REVISAO[r] ?? BADGE_REVISAO.pendente!;
