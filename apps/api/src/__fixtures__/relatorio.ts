// Relatório sintético (dados simulados) para os testes de XLSX, PDF e gráfico (#102).
import type { Relatorio } from '../mcp/arquivos/tabela';

export const RELATORIO: Relatorio = {
  titulo: 'Relatório de gastos',
  subtitulo: 'Gastos da frota',
  periodo: { from: '2026-10', to: '2026-10' },
  recorte: 'Unidade AM Sinop',
  geradoEm: new Date('2026-11-20T15:00:00Z'),
  fonte: 'FrotAI, sistema de gestão da frota',
  simulado: true,
  kpis: [
    { rotulo: 'Total', valor: 450150, unidade: 'centavos' },
    { rotulo: 'Economia (%)', valor: 12.5, unidade: 'percentual' },
  ],
  tabela: {
    colunas: [
      { chave: 'grupo', rotulo: 'Grupo' },
      { chave: 's0', rotulo: 'Combustível', unidade: 'centavos' },
      { chave: 'litros', rotulo: 'Litros', unidade: 'litros' },
    ],
    linhas: [
      { grupo: 'Sinop', s0: 300000, litros: 500.5 },
      { grupo: 'Sinop II', s0: 150150, litros: null },
    ],
    totais: { grupo: 'Total', s0: 450150, litros: 500.5 },
    total: 3,
  },
};
