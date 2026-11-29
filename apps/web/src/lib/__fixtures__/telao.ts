// Respostas da API (snake_case) usadas nos testes do telão.
export const PAINEL = {
  visao: 'operacional',
  kpis: [
    { rotulo: 'Veículos ativos', valor: '130', variacao: '4 em manutenção', tom: 'neutro' },
    { rotulo: 'Bloqueados no Prime', valor: '2', variacao: '1 com liberação', tom: 'critico' },
  ],
  excecoes: [
    {
      id: 'bloq',
      rotulo: 'Bloqueado',
      tom: 'critico',
      funcionalidade: 'F04',
      texto: '2 veículos bloqueados no Prime: QBX-4F21, RAC-2J09',
      origem: 'prime',
      href: '/veiculos',
    },
  ],
};

export const SEMANA = [
  { veiculo_id: 'v1', placa: 'RAC2J09', status: 'bloqueado', prazo: '2026-11-27T21:00:00Z' },
  { veiculo_id: 'v2', placa: 'QBX4F21', status: 'bloqueado', prazo: '2026-11-27T21:00:00Z' },
  { veiculo_id: 'v3', placa: 'QCT7H44', status: 'entregue', prazo: '2026-12-04T21:00:00Z' },
  { veiculo_id: 'v4', placa: 'QAA1B23', status: 'vence_24h', prazo: '2026-12-04T21:00:00Z' },
];

const chamado = (id: string, etapa: string, abertoEm: string, atrasado = false) => ({
  id,
  protocolo: `CH-${id}`,
  placa: 'QBX4F21',
  categoria: 'mecanica',
  categoria_nome: id === '2' ? null : 'Mecânica',
  etapa,
  atrasado,
  aberto_em: abertoEm,
  descricao: 'Barulho no freio',
});

export const CHAMADOS_NOVOS = [chamado('1', 'novo', '2026-11-28T10:00:00Z')];
export const CHAMADOS_EM_TRATAMENTO = [chamado('2', 'em_tratamento', '2026-11-29T10:00:00Z', true)];

export const GASTOS = {
  linhas: [
    { categoria: 'combustivel', valor: 1000.1 },
    { categoria: 'manutencao', valor: 500 },
    { categoria: 'combustivel', valor: 0.2 },
    { categoria: null, valor: 99 },
  ],
  origem: { combustivel: 'prime', manutencao: 'planilha', locacao: 'planilha' },
};
