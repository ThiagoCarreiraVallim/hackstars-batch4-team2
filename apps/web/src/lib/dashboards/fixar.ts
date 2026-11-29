// "Fixar no painel" nos cartões do assistente (#107): o widget guarda a consulta que gerou o
// cartão (ferramenta + argumentos da chamada), nunca o número. Sem a chamada (histórico antigo)
// ou quando a consulta não vira widget (arquivo, busca de ids), o botão não aparece.
//
// Tipo de gráfico (#134): o widget leva o tipo escolhido no cartão. O `montar_grafico` do agente
// só redesenha um artefato já obtido: o painel guarda a consulta de ORIGEM (a chamada `fonte`),
// e só quando o formato é o mesmo (um `report` que virou barras não vira widget de barras).
import {
  MAX_TITULO_WIDGET,
  ferramentaViraWidget,
  type EventoArtifact,
  type KindArtefato,
  type VisualGrafico,
} from '@frota/domain';
import type { ChamadaFerramenta, MensagemTela } from '../assistente/estado';
import type { ConsultaWidget } from './api';

/** Ferramenta local do agente que redesenha um artefato da conversa (#134). */
export const FERRAMENTA_MONTAR_GRAFICO = 'montar_grafico';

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
    ...(consulta.visual ? { visual: consulta.visual } : {}),
    ...(escolha.destino === NOVO_DASHBOARD
      ? { novoNome: escolha.novoNome.trim() }
      : { dashboardId: escolha.destino }),
  };
}

/** A chamada e o formato de cada artefato da conversa, pelo `toolCallId`. */
export type FontesDaConversa = ReadonlyMap<
  string,
  { chamada: ChamadaFerramenta | undefined; kind: KindArtefato }
>;

export function fontesDaConversa(mensagens: readonly MensagemTela[]): FontesDaConversa {
  const fontes = new Map<string, { chamada: ChamadaFerramenta | undefined; kind: KindArtefato }>();
  for (const m of mensagens) {
    for (const a of m.artefatos) {
      fontes.set(a.toolCallId, {
        chamada: m.ferramentas.find((f) => f.id === a.toolCallId),
        kind: a.kind,
      });
    }
  }
  return fontes;
}

/**
 * A chamada que tem os números: a própria, ou a `fonte` do `montar_grafico` (até 3 níveis).
 * Com `kind`, só vale origem do mesmo formato (o widget guarda o formato da consulta).
 */
export function chamadaDeOrigem(
  chamada: ChamadaFerramenta | undefined,
  fontes: FontesDaConversa,
  kind?: KindArtefato,
): ChamadaFerramenta | undefined {
  let atual = chamada;
  for (let i = 0; i < 3 && atual?.nome === FERRAMENTA_MONTAR_GRAFICO; i++) {
    const origem = fontes.get(String(atual.args.fonte ?? ''));
    if (!origem || (kind && origem.kind !== kind)) return undefined;
    atual = origem.chamada;
  }
  return atual?.nome === FERRAMENTA_MONTAR_GRAFICO ? undefined : atual;
}

export function consultaDoCartao(
  artefato: EventoArtifact,
  chamada: ChamadaFerramenta | undefined,
  fontes: FontesDaConversa = new Map(),
  visual?: VisualGrafico,
): ConsultaWidget | null {
  const origem = chamadaDeOrigem(chamada, fontes, artefato.kind);
  if (!origem || !ferramentaViraWidget(origem.nome, artefato.kind)) return null;
  const t = titulo(artefato.title);
  const tipo = visual ?? ('visual' in artefato ? artefato.visual : undefined);
  return {
    ferramenta: origem.nome,
    argumentos: origem.args,
    ...(t ? { titulo: t } : {}),
    ...(tipo ? { visual: tipo } : {}),
  };
}
