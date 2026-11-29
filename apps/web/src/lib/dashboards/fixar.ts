// "Fixar no painel" nos cartões do assistente (#107): o widget guarda a consulta que gerou o
// cartão (ferramenta + argumentos da chamada), nunca o número. Sem a chamada (histórico antigo)
// ou quando a consulta não vira widget (arquivo, busca de ids), o botão não aparece.
import { MAX_TITULO_WIDGET, ferramentaViraWidget, type EventoArtifact } from '@frota/domain';
import type { ChamadaFerramenta } from '../assistente/estado';
import type { ConsultaWidget } from './api';

function titulo(t: string | undefined): string | undefined {
  const limpo = t?.replace(/\s+/g, ' ').trim();
  if (!limpo) return undefined;
  return limpo.length <= MAX_TITULO_WIDGET ? limpo : `${limpo.slice(0, MAX_TITULO_WIDGET - 1)}…`;
}

/** Valor do seletor de destino para "criar um dashboard novo". */
export const NOVO_DASHBOARD = 'novo';

/** Corpo do `fixarNoPainelAcao` a partir do que a pessoa escolheu no diálogo. */
export function entradaDaFixacao(
  consulta: ConsultaWidget,
  escolha: { destino: string; novoNome: string; titulo: string },
) {
  const t = titulo(escolha.titulo) ?? consulta.titulo;
  return {
    ferramenta: consulta.ferramenta,
    argumentos: consulta.argumentos,
    ...(t ? { titulo: t } : {}),
    ...(escolha.destino === NOVO_DASHBOARD
      ? { novoNome: escolha.novoNome.trim() }
      : { dashboardId: escolha.destino }),
  };
}

export function consultaDoCartao(
  artefato: EventoArtifact,
  chamada: ChamadaFerramenta | undefined,
): ConsultaWidget | null {
  if (!chamada || !ferramentaViraWidget(chamada.nome, artefato.kind)) return null;
  const t = titulo(artefato.title);
  return { ferramenta: chamada.nome, argumentos: chamada.args, ...(t ? { titulo: t } : {}) };
}
