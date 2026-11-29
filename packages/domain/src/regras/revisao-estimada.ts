// F01: previsão da próxima revisão pelo km/dia real dos últimos 90 dias. É estimativa: a tela
// sempre mostra o selo "estimado". Sem km/dia confiável, só o km alvo (sem dias nem data).

const DIA_MS = 24 * 60 * 60 * 1000;

export const INTERVALO_REVISAO_PADRAO_KM = 10_000;
export const JANELA_KM_DIA_PADRAO = 90;
/** Menos que isso entre a 1ª e a última leitura não dá média confiável. */
export const DIAS_MINIMOS_KM_DIA = 7;

export interface LeituraKm {
  em: Date;
  km: number;
}

/**
 * Média de km por dia nas leituras de hodômetro dos últimos `janelaDias` dias. Leitura que
 * volta (ou repete) em relação à anterior é descartada. Menos de 2 leituras válidas ou menos de
 * 7 dias entre a primeira e a última → null.
 */
export function kmPorDia(
  leituras: readonly LeituraKm[],
  agora: Date,
  janelaDias = JANELA_KM_DIA_PADRAO,
): number | null {
  const inicio = agora.getTime() - janelaDias * DIA_MS;
  const ordenadas = leituras
    .filter((l) => l.em.getTime() >= inicio && l.em.getTime() <= agora.getTime())
    .sort((a, b) => a.em.getTime() - b.em.getTime());
  const validas: LeituraKm[] = [];
  for (const l of ordenadas) {
    const anterior = validas.at(-1);
    if (!anterior || l.km > anterior.km) validas.push(l);
  }
  const primeira = validas[0];
  const ultima = validas.at(-1);
  if (!primeira || !ultima || validas.length < 2) return null;
  const dias = (ultima.em.getTime() - primeira.em.getTime()) / DIA_MS;
  if (dias < DIAS_MINIMOS_KM_DIA) return null;
  return Math.round(((ultima.km - primeira.km) / dias) * 10) / 10;
}

export interface PrevisaoRevisao {
  kmAlvo: number;
  /** km até o alvo (0 = já passou ou chegou). */
  faltaKm: number;
  /** Dias até o alvo; null sem km/dia. */
  dias: number | null;
  dataEstimada: Date | null;
  /** `programada` = revisoes_programadas.km_previsto; `intervalo` = múltiplo do intervalo. */
  base: 'programada' | 'intervalo';
  estimado: true;
}

/**
 * Próxima revisão. Com revisão programada não realizada, o alvo é o km dela; senão, o próximo
 * múltiplo do intervalo (10.000 km por padrão) acima do km atual.
 */
export function preverRevisao({
  kmAtual,
  intervaloKm = INTERVALO_REVISAO_PADRAO_KM,
  kmPorDia: media,
  kmProgramado,
  hoje,
}: {
  kmAtual: number;
  intervaloKm?: number;
  kmPorDia: number | null;
  kmProgramado?: number | null;
  hoje: Date;
}): PrevisaoRevisao {
  const programada = kmProgramado !== undefined && kmProgramado !== null;
  const kmAlvo = programada ? kmProgramado : Math.ceil((kmAtual + 1) / intervaloKm) * intervaloKm;
  const faltaKm = Math.max(0, kmAlvo - kmAtual);
  const dias = media && media > 0 ? Math.ceil(faltaKm / media) : null;
  return {
    kmAlvo,
    faltaKm,
    dias,
    dataEstimada: dias === null ? null : new Date(hoje.getTime() + dias * DIA_MS),
    base: programada ? 'programada' : 'intervalo',
    estimado: true,
  };
}
