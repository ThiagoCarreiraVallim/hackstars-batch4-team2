// F14: qual regra de abastecimento vale para um veículo. A mais específica ganha:
// veículo > filial > geral. Entre regras do mesmo nível, a de versão maior.

export type EscopoRegra = 'geral' | 'filial' | 'veiculo';
export type CombustivelFaixa = 'gasolina' | 'etanol' | 'diesel';

export interface RegraAbastecimentoBase {
  escopo: EscopoRegra;
  filialId: string | null;
  veiculoId: string | null;
  ativo: boolean;
  versao: number;
  faixasKmL: Partial<Record<CombustivelFaixa, { min: number; max: number }>>;
}

const PESO: Record<EscopoRegra, number> = { veiculo: 3, filial: 2, geral: 1 };

export function escolherRegraAbastecimento<T extends RegraAbastecimentoBase>(
  regras: readonly T[],
  veiculo: { id: string; filialId: string },
): T | null {
  const aplicaveis = regras.filter(
    (r) =>
      r.ativo &&
      (r.escopo === 'geral' ||
        (r.escopo === 'filial' && r.filialId === veiculo.filialId) ||
        (r.escopo === 'veiculo' && r.veiculoId === veiculo.id)),
  );
  aplicaveis.sort((a, b) => PESO[b.escopo] - PESO[a.escopo] || b.versao - a.versao);
  return aplicaveis[0] ?? null;
}

/**
 * Faixa de km/l do combustível. Flex usa o combustível do abastecimento (gasolina ou
 * etanol); sem ele, a faixa de gasolina.
 */
export function faixaKmL(
  regra: Pick<RegraAbastecimentoBase, 'faixasKmL'> | null,
  combustivel: string | null,
): { min: number; max: number } | null {
  if (!regra || !combustivel) return null;
  const chave: CombustivelFaixa | null =
    combustivel === 'flex'
      ? 'gasolina'
      : combustivel === 'gasolina' || combustivel === 'etanol' || combustivel === 'diesel'
        ? combustivel
        : null;
  return (chave && regra.faixasKmL[chave]) ?? null;
}
