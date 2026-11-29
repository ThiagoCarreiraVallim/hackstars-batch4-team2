// Unidades da Amazônia Máquinas no Prime (respostas do cliente em 29/11, protótipo v14).
// O Prime só traz o código da unidade ("AMAZ03", "AMAZ03 - SERVICOS"); a cidade vem daqui.

export interface CidadeUnidade {
  cidade: string;
  uf: 'MT';
}

/** Código da unidade no Prime → cidade. */
export const CIDADES_UNIDADES: Readonly<Record<string, CidadeUnidade>> = {
  AMAZ01: { cidade: 'Lucas do Rio Verde', uf: 'MT' },
  AMAZ02: { cidade: 'Nova Mutum', uf: 'MT' },
  AMAZ03: { cidade: 'Sorriso', uf: 'MT' },
  AMAZ04: { cidade: 'Sinop', uf: 'MT' },
  AMAZ05: { cidade: 'Matupá', uf: 'MT' },
  AMAZ06: { cidade: 'Alta Floresta', uf: 'MT' },
  AMAZ12: { cidade: 'Ipiranga do Norte', uf: 'MT' },
  AMAZ13: { cidade: 'Tapurah', uf: 'MT' },
  AMAZ14: { cidade: 'Porto dos Gaúchos', uf: 'MT' },
};

/** Segundo o cliente, AMAZ07 a AMAZ11 não existem. */
export const UNIDADES_INEXISTENTES: readonly string[] = [
  'AMAZ07',
  'AMAZ08',
  'AMAZ09',
  'AMAZ10',
  'AMAZ11',
];

/** "  amaz03 - SERVICOS" → "AMAZ03"; sem letras seguidas de dígitos no início = null. */
export function codigoDaUnidade(unidade: string | null | undefined): string | null {
  const m = /^\s*([A-Z]+[0-9]+)/.exec((unidade ?? '').toUpperCase());
  return m ? m[1]! : null;
}

/** Cidade da unidade do Prime; código fora do mapa = null (fica "não informada"). */
export function cidadeDaUnidade(unidade: string | null | undefined): CidadeUnidade | null {
  const codigo = codigoDaUnidade(unidade);
  return (codigo && CIDADES_UNIDADES[codigo]) || null;
}

/** Unidade que aparece nos dados, mas que o cliente diz não existir. */
export function unidadeInexistente(unidade: string | null | undefined): boolean {
  const codigo = codigoDaUnidade(unidade);
  return codigo !== null && UNIDADES_INEXISTENTES.includes(codigo);
}
