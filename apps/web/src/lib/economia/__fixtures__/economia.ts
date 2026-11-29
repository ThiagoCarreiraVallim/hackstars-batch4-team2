// Resposta sintética de GET /indicadores/economia (snake_case, como a API manda).
export const RESPOSTA_ECONOMIA = {
  de: '2031-01',
  ate: '2031-06',
  mes_cidade: '2031-05',
  kpis: {
    gasto: 12500.5,
    economia_conservadora: 410.2,
    economia_maxima: 980.75,
    percentual_conservadora: 3.3,
    percentual_maxima: 7.8,
  },
  por_mes: [
    {
      mes: '2031-05',
      empresa: 'Empresa Teste',
      gasto: 6000,
      litros: 950,
      economia_conservadora: 200,
      economia_maxima: 480,
    },
    {
      mes: '2031-06',
      empresa: 'Empresa Teste',
      gasto: 6500.5,
      litros: 1000,
      economia_conservadora: 210.2,
      economia_maxima: 500.75,
    },
  ],
  por_cidade: [
    {
      cidade: 'Cidade Alfa',
      combustivel: 'diesel_s10',
      litros_mes: 800,
      preco_medio_pago: 6.399,
      menor_preco_hoje: 5.89,
      posto_mais_barato: 'Posto Teste A',
      economia_mes: 407.2,
    },
    {
      cidade: 'Cidade Sem Rede',
      combustivel: 'gasolina',
      litros_mes: 150,
      preco_medio_pago: 6.5,
      menor_preco_hoje: null,
      posto_mais_barato: null,
      economia_mes: null,
    },
  ],
  cobertura: { abastecimentos_com_referencia: 30, total: 40 },
};
