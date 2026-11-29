// Resposta de GET /fechamentos (snake_case, como a API manda). Valores fictícios.
export const F1 = '7a000000-0000-4000-8000-000000000001';
export const F2 = '7a000000-0000-4000-8000-000000000002';
export const F3 = '7a000000-0000-4000-8000-000000000003';

export const filialApi = (o: Record<string, unknown> = {}) => ({
  filial_id: F1,
  filial: 'Sinop',
  nome: 'AMZ Sinop',
  empresa: 'Amazônia',
  situacao: 'pronto',
  total_prime: 5_000,
  total_faturas: 950,
  total_notas: 80,
  total: 6_030,
  abastecimentos: 12,
  pendencias: [],
  sha256: null,
  hash_confere: null,
  assinado_por: null,
  assinado_em: null,
  reaberto: false,
  ...o,
});

export const FECHAMENTO = {
  mes: '2026-10',
  resumo: {
    filiais: 3,
    por_situacao: { coletando: 0, em_revisao: 1, pronto: 1, assinado: 1, enviado: 0 },
    pendencias: 1,
    total: 9_030,
  },
  filiais: [
    filialApi(),
    filialApi({
      filial_id: F2,
      filial: 'Sorriso',
      nome: 'AMZ Sorriso',
      situacao: 'em_revisao',
      total: 1_000,
      pendencias: [
        {
          tipo: 'falta_fatura',
          descricao: 'Fatura da locadora sem valor: Serviços · locação de automóvel',
          valor: 1_200,
        },
      ],
    }),
    filialApi({
      filial_id: F3,
      filial: 'Cuiabá',
      nome: 'AMZ Cuiabá',
      situacao: 'assinado',
      total: 2_000,
      sha256: 'ab'.repeat(32),
      hash_confere: true,
      assinado_por: 'sub-frota',
      assinado_em: '2026-11-03T15:00:00.000Z',
    }),
  ],
};
