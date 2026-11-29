// Resposta de GET /conciliacao (snake_case, como a API manda). Placas e números fictícios.
export const V1 = 'c1000000-0000-4000-8000-000000000001';
export const V2 = 'c1000000-0000-4000-8000-000000000002';

export const linhaApi = (o: Record<string, unknown> = {}) => ({
  veiculo_id: V1,
  placa: 'QBA1D23',
  filial_id: 'f1',
  filial: 'Sinop',
  departamento_id: 'd1',
  departamento: 'Serviços',
  km_abastecido: 2_000,
  km_rastreado: 1_500,
  km_faturado: null,
  km_informado: 1_800,
  ordens_servico: 0,
  fontes_rastreador: ['mobi7'],
  status: 'divergente',
  desvios: [
    {
      comparacao: 'abastecido_x_rastreado',
      diferenca_km: 500,
      diferenca_pct: 33.3,
      acima_da_tolerancia: true,
    },
  ],
  maior_desvio_pct: 33.3,
  aprovacao: null,
  ...o,
});

export const CONCILIACAO = {
  mes: '2026-11',
  tolerancia_pct: 10,
  resumo: {
    veiculos_com_dados: 2,
    veiculos_com_desvio: 1,
    aprovados: 1,
    km_rastreado: 2_300,
    km_faturado: 700,
    km_sem_os: 100,
  },
  fontes: [{ fonte: 'mobi7', importado_em: '2026-11-20T10:00:00.000Z' }],
  linhas: [
    linhaApi(),
    linhaApi({
      veiculo_id: V2,
      placa: 'RAB2C34',
      km_abastecido: null,
      km_rastreado: 800,
      km_faturado: 700,
      km_informado: null,
      ordens_servico: 2,
      desvios: [
        {
          comparacao: 'faturado_x_rastreado',
          diferenca_km: -100,
          diferenca_pct: 12.5,
          acima_da_tolerancia: true,
        },
      ],
      maior_desvio_pct: 12.5,
      aprovacao: {
        km_abastecido: null,
        km_rastreado: 800,
        km_faturado: 700,
        maior_desvio_pct: 12.5,
        justificativa: 'Atendimento interno sem OS',
        aprovado_por: 'sub-frota',
        aprovado_em: '2026-11-25T12:00:00.000Z',
      },
    }),
  ],
};
