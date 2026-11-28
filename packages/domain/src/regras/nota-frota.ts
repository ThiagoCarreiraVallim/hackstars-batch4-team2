// Nota da Frota (0 a 100) por filial: média ponderada de quatro componentes, cada um de 0 a 1.
//   checklists em dia     = veículos com checklist em dia ÷ veículos
//   chamados no prazo     = chamados resolvidos (ou ainda abertos) dentro do SLA ÷ chamados
//   cadastros completos   = cadastros sem campo essencial faltando ÷ cadastros
//   tempo de resposta     = SLA médio ÷ tempo médio de resolução (máx. 1)
// Componente sem dado no período fica de fora e os pesos dos outros são redistribuídos.

export const COMPONENTES_NOTA = [
  'checklists_em_dia',
  'chamados_no_prazo',
  'cadastros_completos',
  'tempo_resposta',
] as const;
export type ComponenteNota = (typeof COMPONENTES_NOTA)[number];

export type PesosNota = Record<ComponenteNota, number>;
export const PESOS_NOTA_PADRAO: PesosNota = {
  checklists_em_dia: 25,
  chamados_no_prazo: 25,
  cadastros_completos: 25,
  tempo_resposta: 25,
};

const ROTULOS: Record<ComponenteNota, string> = {
  checklists_em_dia: 'Checklists em dia',
  chamados_no_prazo: 'Chamados no prazo',
  cadastros_completos: 'Cadastros completos',
  tempo_resposta: 'Tempo de resposta',
};

export interface EntradaNota {
  checklists: { emDia: number; total: number };
  chamados: { noPrazo: number; total: number };
  cadastros: { completos: number; total: number };
  /** Horas médias até resolver e SLA médio (horas) dos mesmos chamados. */
  tempoResposta: { horasMedias: number | null; slaMedioHoras: number | null };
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

/** Faixas: boa ≥ 80, atenção ≥ 60, crítica abaixo. */
export function faixaDaNota(nota: number | null): FaixaNota {
  if (nota === null) return 'sem_dados';
  if (nota >= 80) return 'boa';
  if (nota >= 60) return 'atencao';
  return 'critica';
}

export function calcularNotaFrota(
  entrada: EntradaNota,
  pesos: PesosNota = PESOS_NOTA_PADRAO,
): NotaFrota {
  if (Object.values(pesos).some((p) => !Number.isFinite(p) || p < 0)) {
    throw new RangeError('Pesos da Nota da Frota devem ser números não negativos.');
  }
  const { horasMedias, slaMedioHoras } = entrada.tempoResposta;
  const tempo =
    horasMedias === null || slaMedioHoras === null || slaMedioHoras <= 0
      ? null
      : horasMedias <= 0
        ? 1
        : Math.min(1, slaMedioHoras / horasMedias);

  const brutos: Record<ComponenteNota, { valor: number | null; detalhe: string }> = {
    checklists_em_dia: {
      valor: razao(entrada.checklists.emDia, entrada.checklists.total),
      detalhe: `${entrada.checklists.emDia} de ${entrada.checklists.total} veículos`,
    },
    chamados_no_prazo: {
      valor: razao(entrada.chamados.noPrazo, entrada.chamados.total),
      detalhe: `${entrada.chamados.noPrazo} de ${entrada.chamados.total} chamados`,
    },
    cadastros_completos: {
      valor: razao(entrada.cadastros.completos, entrada.cadastros.total),
      detalhe: `${entrada.cadastros.completos} de ${entrada.cadastros.total} cadastros`,
    },
    tempo_resposta: {
      valor: tempo,
      detalhe:
        tempo === null
          ? 'sem chamados no período'
          : `${arred(horasMedias!)} h em média para SLA de ${arred(slaMedioHoras!)} h`,
    },
  };

  const comDado = COMPONENTES_NOTA.filter((c) => brutos[c].valor !== null && pesos[c] > 0);
  const somaPesos = comDado.reduce((s, c) => s + pesos[c], 0);
  const componentes = COMPONENTES_NOTA.map((codigo): ComponenteCalculado => {
    const { valor, detalhe } = brutos[codigo];
    const pontos =
      valor === null || somaPesos === 0 ? 0 : arred((valor * pesos[codigo] * 100) / somaPesos, 2);
    return {
      codigo,
      rotulo: ROTULOS[codigo],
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
  const fora = COMPONENTES_NOTA.filter((c) => !comDado.includes(c)).map((c) => ROTULOS[c]);
  const pior = [...componentes]
    .filter((c) => c.valor !== null && c.peso > 0)
    .sort((a, b) => a.valor! - b.valor!)[0]!;
  const motivo =
    `Nota ${nota}; ponto mais fraco: ${pior.rotulo.toLowerCase()} (${pior.detalhe}).` +
    (fora.length ? ` Sem dado: ${fora.join(', ').toLowerCase()}.` : '');
  return { nota, faixa: faixaDaNota(nota), componentes, motivo };
}
