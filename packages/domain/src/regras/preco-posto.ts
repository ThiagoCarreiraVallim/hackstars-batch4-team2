// Preço do litro corrigido à mão no Cadastro (Postos e preços) e filial com cidade pendente.
// O condutor vê esse preço junto do posto recomendado; preço fora da faixa é erro de digitação.
import { z } from 'zod';
import type { ProdutoPosto } from '../schemas';

/** Faixa aceita para o litro, em R$ (exclusiva nas duas pontas). */
export const PRECO_LITRO_MIN = 0;
export const PRECO_LITRO_MAX = 20;

const COM_ARTIGO: Record<ProdutoPosto, string> = {
  gasolina: 'da gasolina',
  etanol: 'do etanol',
  diesel: 'do diesel',
  diesel_s10: 'do diesel S10',
};

/** "Preço do diesel inválido." */
export function mensagemPrecoInvalido(produto: ProdutoPosto): string {
  return `Preço ${COM_ARTIGO[produto]} inválido.`;
}

/** Litro em R$: maior que 0 e menor que 20, até 3 casas. */
export const precoLitroSchema = z
  .number()
  .gt(PRECO_LITRO_MIN)
  .lt(PRECO_LITRO_MAX)
  .multipleOf(0.001);

export type LeituraPreco = { ok: true; valor: number | null } | { ok: false };

/**
 * Lê o preço digitado com vírgula ou ponto ("6,39", "R$ 6.39"). Vazio = sem mudança (null).
 * Fora da faixa, com mais de 3 casas ou com milhar = inválido.
 */
export function lerPrecoLitro(texto: string): LeituraPreco {
  const limpo = texto.replace(/R\$/i, '').trim();
  if (!limpo) return { ok: true, valor: null };
  if (!/^\d{1,2}([.,]\d{1,3})?$/.test(limpo)) return { ok: false };
  const valor = Number(limpo.replace(',', '.'));
  return precoLitroSchema.safeParse(valor).success ? { ok: true, valor } : { ok: false };
}

/** Filial vinda do Prime sem cidade ("Não informada" ou vazia): mostra "a confirmar". */
export function cidadeAConfirmar(cidade: string | null | undefined): boolean {
  const c = (cidade ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
  return c === '' || c === 'nao informada' || c === 'nao informado';
}
