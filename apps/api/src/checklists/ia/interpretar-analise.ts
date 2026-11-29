// Leitura da resposta do Rekognition (já normalizada em AnaliseFoto). Função pura. As listas
// de rótulos e os limiares ficam aqui, num só lugar, para calibrar depois com fotos reais.
import type { AnaliseFoto } from './cliente-visao';

/** Rótulos do DetectLabels que indicam veículo na foto externa. */
export const ROTULOS_VEICULO = [
  'Car',
  'Vehicle',
  'Truck',
  'Pickup Truck',
  'Van',
  'Bus',
  'Suv',
  'Motorcycle',
  'Tractor',
  'Machine',
  'Wheel',
  'Tire',
  'Bumper',
  'Headlight',
  'License Plate',
] as const;

/** Rótulos que indicam o painel com o hodômetro. */
export const ROTULOS_PAINEL = [
  'Dashboard',
  'Speedometer',
  'Gauge',
  'Odometer',
  'Tachometer',
  'Steering Wheel',
] as const;

export const LIMIARES = {
  /** Confiança mínima (0–100) de um rótulo de veículo. */
  CONFIANCA_VEICULO: 70,
  /** Confiança mínima de um rótulo de painel. */
  CONFIANCA_PAINEL: 60,
  /** Abaixo disso a foto é ilegível (tremida, desfocada). */
  NITIDEZ_MINIMA: 10,
  /** Abaixo disso a foto é ilegível (escura demais). */
  BRILHO_MINIMO: 15,
  /** Entre BRILHO_MINIMO e este valor: alerta de pouca luz. */
  BRILHO_ALERTA: 30,
  /** |km lido − km informado| acima disso: alerta. */
  KM_DIVERGENCIA_MAXIMA: 1_000,
  /** km lido − km anterior acima disso: alerta (mesmo limite do agente, tools.py). */
  SALTO_KM_MAXIMO: 5_000,
} as const;

export const POSICOES_EXTERNAS = ['frente', 'traseira', 'lateral_direita', 'lateral_esquerda'];
export const POSICOES_PAINEL = ['painel', 'painel_hodometro'];

export const posicaoExterna = (posicao: string) => POSICOES_EXTERNAS.includes(posicao);
export const posicaoPainel = (posicao: string) => POSICOES_PAINEL.includes(posicao);

/** Placa Mercosul (ABC1D23) ou modelo antigo (ABC1234), sem espaço nem hífen. */
const PLACA = /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/;

export const normalizarTextoPlaca = (texto: string) => texto.replace(/[\s-]/g, '').toUpperCase();

export interface Leitura {
  veiculoPresente: boolean;
  painelPresente: boolean;
  placaLida: string | null;
  kmLido: number | null;
}

/** Números de 3 a 7 dígitos de uma linha ("123.456 km" → 123456). */
export function numerosDeHodometro(linha: string): number[] {
  const semSeparador = linha.replace(/(\d)[.,](?=\d)/g, '$1');
  return (semSeparador.match(/\d+/g) ?? [])
    .filter((n) => n.length >= 3 && n.length <= 7)
    .map(Number);
}

function escolherKm(candidatos: number[], referencia: number | null): number | null {
  if (!candidatos.length) return null;
  if (referencia == null) return Math.max(...candidatos);
  return candidatos.reduce((melhor, n) =>
    Math.abs(n - referencia) < Math.abs(melhor - referencia) ? n : melhor,
  );
}

const temRotulo = (analise: AnaliseFoto, nomes: readonly string[], confianca: number) =>
  analise.rotulos.some((r) => nomes.includes(r.nome) && r.confianca >= confianca);

/**
 * O que dá para afirmar da foto. `kmReferencia` é o km informado no checklist: entre os
 * números lidos no painel, vale o mais perto dele (sem ele, o maior). O km só é lido nas fotos
 * do painel e a placa só nas outras (número de telefone na lateral não vira km).
 */
export function interpretarAnalise(
  analise: AnaliseFoto,
  posicao: string,
  { kmReferencia }: { kmReferencia: number | null },
): Leitura {
  const painel = posicaoPainel(posicao);
  const linhas = analise.textos.map((t) => t.texto);
  const placaLida = painel
    ? null
    : (linhas.map(normalizarTextoPlaca).find((t) => PLACA.test(t)) ?? null);
  const kmLido = painel
    ? escolherKm(
        linhas.filter((l) => !PLACA.test(normalizarTextoPlaca(l))).flatMap(numerosDeHodometro),
        kmReferencia,
      )
    : null;
  return {
    veiculoPresente: temRotulo(analise, ROTULOS_VEICULO, LIMIARES.CONFIANCA_VEICULO),
    painelPresente: temRotulo(analise, ROTULOS_PAINEL, LIMIARES.CONFIANCA_PAINEL) || kmLido != null,
    placaLida,
    kmLido,
  };
}
