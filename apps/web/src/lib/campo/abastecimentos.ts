// Aba Postos do /campo: último abastecimento, extrato paginado ("Carregar mais") e o texto das
// regras do posto. O frentista lança no Prime; o condutor só consulta.
import { ROTULOS_BLOQUEIO_PRIME, classificarBloqueioPrime } from '@frota/domain';
import type { AbastecimentoCampo, CampoApi, RegraCampo } from './api';
import type { Combustivel } from './postos';

export const TAMANHO_PAGINA = 20;
/** A API aceita limite até 1000. */
export const PAGINA_MAXIMA = 50;

const ROTULOS_COMBUSTIVEL: Record<Combustivel, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  diesel: 'Diesel',
  flex: 'Flex',
};

/** "?pagina=3" → 3; ausente, inválido ou fora da faixa → 1 ou o máximo. */
export function lerPagina(valor: string | string[] | undefined): number {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  const n = Number.parseInt(bruto ?? '', 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, PAGINA_MAXIMA);
}

export interface Extrato {
  itens: AbastecimentoCampo[];
  pagina: number;
  /** Veio página cheia: pode haver mais. */
  temMais: boolean;
}

/** Os 20 × N mais recentes do veículo (a lista cresce a cada "Carregar mais"). */
export async function buscarExtrato(
  api: Pick<CampoApi, 'abastecimentos'>,
  veiculoId: string,
  pagina = 1,
): Promise<Extrato> {
  const limite = TAMANHO_PAGINA * pagina;
  const itens = [...(await api.abastecimentos({ veiculo_id: veiculoId, limite }))].sort(
    (a, b) => b.ocorridoEm.getTime() - a.ocorridoEm.getTime(),
  );
  return { itens, pagina, temMais: itens.length >= limite && pagina < PAGINA_MAXIMA };
}

/** Combustível como o Prime registrou (ex.: "DIESEL S10"); senão, o do cadastro. */
export function combustivelDoAbastecimento(
  a: Pick<AbastecimentoCampo, 'produtoPrime' | 'combustivel'>,
): string {
  return a.produtoPrime?.trim() || ROTULOS_COMBUSTIVEL[a.combustivel];
}

const temRotulo = (codigo: string): codigo is keyof typeof ROTULOS_BLOQUEIO_PRIME =>
  Object.hasOwn(ROTULOS_BLOQUEIO_PRIME, codigo);

/** Motivo real da recusa; null quando aprovado ou sem motivo informado. */
export function motivoDaRecusa(
  a: Pick<AbastecimentoCampo, 'status' | 'codigoBloqueio' | 'motivoRecusa' | 'mensagemPrime'>,
): string | null {
  if (a.status !== 'recusado') return null;
  if (a.codigoBloqueio && temRotulo(a.codigoBloqueio))
    return ROTULOS_BLOQUEIO_PRIME[a.codigoBloqueio];
  return a.motivoRecusa?.trim() || classificarBloqueioPrime(a.mensagemPrime)?.rotulo || null;
}

/** "Prime: {texto exato}" quando o Prime mandou mensagem. */
export function mensagemDoPrime(a: Pick<AbastecimentoCampo, 'mensagemPrime'>): string | null {
  const m = a.mensagemPrime?.trim();
  return m ? `Prime: ${m}` : null;
}

/** Preço por litro informado ou calculado (valor ÷ litros). */
export function precoPorLitro(
  a: Pick<AbastecimentoCampo, 'precoLitro' | 'valor' | 'litros'>,
): number | null {
  if (a.precoLitro !== null) return a.precoLitro;
  return a.litros > 0 ? a.valor / a.litros : null;
}

export function textoRegra(
  regra: RegraCampo,
  veiculo: { modelo: string; capacidadeTanqueL: number | null },
): string {
  const partes = [
    `${regra.horaInicio} às ${regra.horaFim}, intervalo de ${regra.intervaloMinimoMin} min, máximo de ${regra.maxPorDia} por dia.`,
  ];
  if (veiculo.capacidadeTanqueL !== null && veiculo.capacidadeTanqueL > 0) {
    const litros = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(
      veiculo.capacidadeTanqueL,
    );
    partes.push(`Tanque do ${veiculo.modelo}: ${litros} L.`);
  }
  partes.push('Se o sistema recusar o abastecimento, a gestão é avisada.');
  return partes.join(' ');
}
