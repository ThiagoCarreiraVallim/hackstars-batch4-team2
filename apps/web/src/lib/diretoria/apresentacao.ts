// Textos e cores das telas da diretoria e da Nota da Frota (pt-BR, R$).
import type { Tom } from '@frota/ui';

const moeda = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  maximumFractionDigits: 0,
});
const decimal1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });
const limpar = (s: string) => s.replace(/\u00a0/g, ' ');

/** "R$ 12,3 mil", "R$ 1,2 mi", "R$ 850". */
export function reaisCompacto(valor: number): string {
  const abs = Math.abs(valor);
  if (abs >= 1_000_000) return `R$ ${decimal1.format(abs / 1_000_000)} mi`;
  if (abs >= 1_000) return `R$ ${decimal1.format(abs / 1_000)} mil`;
  return limpar(moeda.format(abs));
}

/** "R$ 12,3 mil acima da meta" (vermelho) ou "... abaixo da meta" (verde). */
export function emRelacaoAMeta(excesso: number): { texto: string; tom: Tom } {
  if (Math.abs(excesso) < 0.5) return { texto: 'na meta', tom: 'neutro' };
  return excesso > 0
    ? { texto: `${reaisCompacto(excesso)} acima da meta`, tom: 'critico' }
    : { texto: `${reaisCompacto(excesso)} abaixo da meta`, tom: 'sucesso' };
}

/** "R$ 8,4 mil acima". */
export const acima = (excesso: number) => `${reaisCompacto(excesso)} acima`;

export type FaixaNotaTela = 'ok' | 'atencao' | 'critico' | 'neutro';

/** Nota da Frota: ≥ 85 ok, ≥ 65 atenção, abaixo crítico. */
export function faixaDaNotaTela(nota: number | null): FaixaNotaTela {
  if (nota === null) return 'neutro';
  if (nota >= 85) return 'ok';
  if (nota >= 65) return 'atencao';
  return 'critico';
}

export const ROTULO_FAIXA: Record<FaixaNotaTela, string> = {
  ok: 'Boa',
  atencao: 'Atenção',
  critico: 'Crítica',
  neutro: 'Sem dados',
};

/** Classe da barra pela faixa (tokens ok/atenção/crítico do tema). */
export const BARRA_FAIXA: Record<FaixaNotaTela, string> = {
  ok: 'bg-ok',
  atencao: 'bg-atencao',
  critico: 'bg-critico',
  neutro: 'bg-muted-foreground',
};

/** Variação do gasto: subir é ruim (crítico), cair é bom. */
export function deltaGasto(variacaoPct: number | null) {
  if (variacaoPct === null) return undefined;
  const sinal = variacaoPct > 0 ? '+' : '';
  return {
    valor: `${sinal}${decimal1.format(variacaoPct)}%`,
    direcao:
      variacaoPct > 0
        ? ('sobe' as const)
        : variacaoPct < 0
          ? ('desce' as const)
          : ('estavel' as const),
    tom:
      variacaoPct > 0
        ? ('critico' as const)
        : variacaoPct < 0
          ? ('ok' as const)
          : ('neutro' as const),
    descricao: 'em relação ao período anterior',
  };
}

export const notaTexto = (nota: number | null) => (nota === null ? '—' : decimal1.format(nota));
