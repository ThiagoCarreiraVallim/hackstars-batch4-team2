// Classifica o motivo de bloqueio que vem do Prime (`ParametroBloqueio` do relatório de
// abastecimentos). O Prime corta o texto em ~25 caracteres ("Media/Km Veiculo em Restr"),
// então a comparação é por começo de texto, sem acento e sem caixa. Texto novo = linha nova
// em PADROES + teste; o que não casar vira `outro` com o texto original como rótulo.
import type { BloqueioPrime } from '../schemas';

export interface BloqueioPrimeClassificado {
  codigo: BloqueioPrime;
  /** Texto para a tela (pt-BR). */
  rotulo: string;
}

export const ROTULOS_BLOQUEIO_PRIME: Record<Exclude<BloqueioPrime, 'outro'>, string> = {
  media_km: 'Média de km/l fora da faixa do veículo',
  venda_cancelada: 'Venda cancelada',
  condutor_nao_autorizado: 'Condutor não autorizado para o veículo',
  combustivel_nao_autorizado: 'Combustível não autorizado para o veículo',
  capacidade_tanque: 'Capacidade do tanque excedida',
};

const PADROES: [prefixo: string, codigo: Exclude<BloqueioPrime, 'outro'>][] = [
  ['media/km', 'media_km'],
  ['media km', 'media_km'],
  ['venda cancelada', 'venda_cancelada'],
  ['condutor nao autoriz', 'condutor_nao_autorizado'],
  ['combustivel nao autoriz', 'combustivel_nao_autorizado'],
  ['capacidade do tanque', 'capacidade_tanque'],
  ['capacidade de tanque', 'capacidade_tanque'],
];

function chaveTexto(valor: string): string {
  return valor
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** null = sem motivo (transação OK ou campo vazio). */
export function classificarBloqueioPrime(
  parametro: string | null | undefined,
): BloqueioPrimeClassificado | null {
  const original = parametro?.replace(/\s+/g, ' ').trim();
  if (!original || original === '-') return null;
  const k = chaveTexto(original);
  const achado = PADROES.find(([prefixo]) => k.startsWith(prefixo));
  if (achado) return { codigo: achado[1], rotulo: ROTULOS_BLOQUEIO_PRIME[achado[1]] };
  return { codigo: 'outro', rotulo: original };
}
