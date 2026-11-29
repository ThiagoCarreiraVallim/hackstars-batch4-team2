// Nota da Frota (0 a 100) por filial: média ponderada de quatro componentes, cada um de 0 a 1.
//   checklists em dia        (30) = veículo-semanas sem bloqueio ÷ veículo-semanas
//   chamados no prazo        (30) = chamados resolvidos (ou ainda abertos) dentro do prazo ÷ chamados
//   cadastros completos      (20) = pessoas ativas com cadastro completo ÷ pessoas ativas
//   chamados com responsável (20) = chamados com responsável definido ÷ chamados
// Componente sem dado no período fica de fora e os pesos dos outros são redistribuídos.

export const COMPONENTES_NOTA = [
  'checklists_em_dia',
  'chamados_no_prazo',
  'cadastros_completos',
  'chamados_com_responsavel',
] as const;
export type ComponenteNota = (typeof COMPONENTES_NOTA)[number];

export type PesosNota = Record<ComponenteNota, number>;
export const PESOS_NOTA_PADRAO: PesosNota = {
  checklists_em_dia: 30,
  chamados_no_prazo: 30,
  cadastros_completos: 20,
  chamados_com_responsavel: 20,
};

export const ROTULOS_NOTA: Record<ComponenteNota, string> = {
  checklists_em_dia: 'Checklists em dia',
  chamados_no_prazo: 'Chamados no prazo',
  cadastros_completos: 'Cadastros completos',
  chamados_com_responsavel: 'Chamados com responsável',
};

/** Meta da Nota da Frota (linha tracejada nos gráficos). */
export const META_NOTA = 85;

export interface EntradaNota {
  checklists: { emDia: number; total: number };
  chamados: { noPrazo: number; total: number };
  cadastros: { completos: number; total: number };
  chamadosComResponsavel: { comResponsavel: number; total: number };
}

export interface ComponenteCalculado {
  codigo: ComponenteNota;
  rotulo: string;
  /** 0 a 1; null = sem dado no período. */
  valor: number | null;
  peso: number;
  /** Pontos que o componente somou na nota (0 a 100 no total). */
  pontos: number;
  detalhe: string;
}

export type FaixaNota = 'boa' | 'atencao' | 'critica' | 'sem_dados';

export interface NotaFrota {
  nota: number | null;
  faixa: FaixaNota;
  componentes: ComponenteCalculado[];
  motivo: string;
}

const arred = (n: number, casas = 1) => Math.round(n * 10 ** casas) / 10 ** casas;
const razao = (parte: number, total: number) =>
  total > 0 ? Math.min(1, Math.max(0, parte / total)) : null;

/** Faixas: boa ≥ 85, atenção ≥ 65, crítica abaixo. */
export function faixaDaNota(nota: number | null): FaixaNota {
  if (nota === null) return 'sem_dados';
  if (nota >= 85) return 'boa';
  if (nota >= 65) return 'atencao';
  return 'critica';
}

/** Soma as entradas (ex.: várias filiais de uma empresa) para calcular uma nota só. */
export function somarEntradasNota(entradas: EntradaNota[]): EntradaNota {
  const soma: EntradaNota = {
    checklists: { emDia: 0, total: 0 },
    chamados: { noPrazo: 0, total: 0 },
    cadastros: { completos: 0, total: 0 },
    chamadosComResponsavel: { comResponsavel: 0, total: 0 },
  };
  for (const e of entradas) {
    soma.checklists.emDia += e.checklists.emDia;
    soma.checklists.total += e.checklists.total;
    soma.chamados.noPrazo += e.chamados.noPrazo;
    soma.chamados.total += e.chamados.total;
    soma.cadastros.completos += e.cadastros.completos;
    soma.cadastros.total += e.cadastros.total;
    soma.chamadosComResponsavel.comResponsavel += e.chamadosComResponsavel.comResponsavel;
    soma.chamadosComResponsavel.total += e.chamadosComResponsavel.total;
  }
  return soma;
}

export function calcularNotaFrota(
  entrada: EntradaNota,
  pesos: PesosNota = PESOS_NOTA_PADRAO,
): NotaFrota {
  if (Object.values(pesos).some((p) => !Number.isFinite(p) || p < 0)) {
    throw new RangeError('Pesos da Nota da Frota devem ser números não negativos.');
  }
  const { checklists, chamados, cadastros, chamadosComResponsavel: resp } = entrada;
  const brutos: Record<ComponenteNota, { valor: number | null; detalhe: string }> = {
    checklists_em_dia: {
      valor: razao(checklists.emDia, checklists.total),
      detalhe: `${checklists.emDia} de ${checklists.total} veículo-semanas`,
    },
    chamados_no_prazo: {
      valor: razao(chamados.noPrazo, chamados.total),
      detalhe: `${chamados.noPrazo} de ${chamados.total} chamados`,
    },
    cadastros_completos: {
      valor: razao(cadastros.completos, cadastros.total),
      detalhe: `${cadastros.completos} de ${cadastros.total} cadastros`,
    },
    chamados_com_responsavel: {
      valor: razao(resp.comResponsavel, resp.total),
      detalhe: `${resp.comResponsavel} de ${resp.total} chamados`,
    },
  };

  const comDado = COMPONENTES_NOTA.filter((c) => brutos[c].valor !== null && pesos[c] > 0);
  const somaPesos = comDado.reduce((s, c) => s + pesos[c], 0);
  const componentes = COMPONENTES_NOTA.map((codigo): ComponenteCalculado => {
    const { valor, detalhe } = brutos[codigo];
    const pontos =
      valor === null || somaPesos === 0 || pesos[codigo] === 0
        ? 0
        : arred((valor * pesos[codigo] * 100) / somaPesos, 2);
    return {
      codigo,
      rotulo: ROTULOS_NOTA[codigo],
      valor: valor === null ? null : arred(valor, 4),
      peso: pesos[codigo],
      pontos,
      detalhe,
    };
  });

  if (somaPesos === 0) {
    return {
      nota: null,
      faixa: 'sem_dados',
      componentes,
      motivo: 'Sem dados no período para calcular a nota.',
    };
  }
  const nota = arred(componentes.reduce((s, c) => s + c.pontos, 0));
  const fora = COMPONENTES_NOTA.filter((c) => !comDado.includes(c)).map((c) => ROTULOS_NOTA[c]);
  const pior = [...componentes]
    .filter((c) => c.valor !== null && c.peso > 0)
    .sort((a, b) => a.valor! - b.valor!)[0]!;
  const motivo =
    `Nota ${nota}; ponto mais fraco: ${pior.rotulo.toLowerCase()} (${pior.detalhe}).` +
    (fora.length ? ` Sem dado: ${fora.join(', ').toLowerCase()}.` : '');
  return { nota, faixa: faixaDaNota(nota), componentes, motivo };
}
