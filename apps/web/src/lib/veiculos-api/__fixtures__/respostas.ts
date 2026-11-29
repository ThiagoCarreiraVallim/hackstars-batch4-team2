// Respostas SIMULADAS da API (snake_case, como no fio) para os testes do web. Placas e nomes
// são sintéticos.
export const VEICULO_GESTAO_JSON = {
  id: 'c1000000-0000-4000-8000-000000000005',
  placa: 'RQP3E45',
  marca: 'Volkswagen',
  modelo: 'Polo',
  ano: 2024,
  situacao: 'ativo',
  frota: 'locada',
  vinculo: 'locado',
  cartao_status: 'liberado',
  empresa_id: null,
  filial: { id: 'f1', nome: 'Sinop' },
  departamento: { id: 'd1', nome: 'Serviços' },
  condutores: [
    { pessoa_id: 'p1', nome: 'Pessoa Simulada A', principal: true },
    { pessoa_id: 'p2', nome: 'Pessoa Simulada B', principal: false },
  ],
  km_atual: 18240,
  revisao: {
    km_alvo: 20000,
    falta_km: 1760,
    dias: 44,
    data_estimada: '2027-01-11',
    base: 'intervalo',
    intervalo_km: 10000,
    km_por_dia: 40,
    estimado: true,
  },
  crlv: {
    situacao: 'nao_liberado',
    vencimento: '2026-12-31',
    situacao_vencimento: 'vence_em_breve',
  },
};

export const CRLV_JSON = {
  documento_id: 'doc-1',
  vencimento: '2026-12-31',
  situacao_vencimento: 'vence_em_breve',
  exercicio: '2026',
  liberado: false,
  liberado_em: null,
  enviado_em: '2026-11-20T12:00:00.000Z',
  sha256: 'a'.repeat(64),
  mimetype: 'application/pdf',
};

export const FICHA_JSON = {
  id: VEICULO_GESTAO_JSON.id,
  placa: 'RQP3E45',
  marca: 'Volkswagen',
  modelo: 'Polo',
  ano: 2024,
  combustivel: 'flex',
  capacidade_tanque_l: 52,
  situacao: 'ativo',
  frota: 'locada',
  vinculo: 'locado',
  cartao_status: 'liberado',
  cartao_motivo: null,
  filial: { id: 'f1', nome: 'Sinop' },
  departamento: { id: 'd1', nome: 'Serviços' },
  prime_atualizado_em: '2026-11-28T12:00:00.000Z',
  km_atual: 18240,
  km_no_mes: 340,
  consumo_km_l: 9.8,
  gasto_combustivel_mes: 490,
  abastecimentos_mes: 2,
  revisao: VEICULO_GESTAO_JSON.revisao,
  crlv: { ...VEICULO_GESTAO_JSON.crlv, documento: CRLV_JSON },
};

export const CONDUTOR_JSON = {
  pessoa_id: 'p1',
  nome: 'Pessoa Simulada A',
  principal: true,
  cargo: 'Técnico',
  departamento: 'SIN01 - SERVICOS',
  telefones: ['(65) •••••-0001'],
  cnh_validade: '2027-06-01',
  cnh_situacao: 'valida',
  checklists90d: 3,
  abastecimentos90d: 5,
};

export const SEMANA_JSON = {
  veiculo_id: VEICULO_GESTAO_JSON.id,
  placa: 'RQP3E45',
  modelo: 'Polo',
  departamento: null,
  usuarios: [],
  status: 'entregue',
  prazo: '2026-11-27T21:00:00.000Z',
  ultimo_checklist_em: '2026-11-25T12:00:00.000Z',
  aprovacao_ate: null,
};

export const CHECKLIST_JSON = {
  id: 'ck1',
  realizado_em: '2026-11-25T12:00:00.000Z',
  condutor_nome: 'Pessoa Simulada A',
  km: 18000,
  itens_nok: ['Pneu dianteiro'],
  prazo_situacao: 'no_prazo',
  revisao: 'aprovado',
  fotos: [{ sha256: 'b'.repeat(64) }],
};

export const ABASTECIMENTO_JSON = {
  id: 'ab1',
  ocorrido_em: '2026-11-20T12:00:00.000Z',
  condutor: 'Pessoa Simulada A',
  posto: 'Posto Simulado',
  litros: 42.1,
  preco_litro: 5.939,
  valor: 250,
  km: 18000,
  status: 'recusado',
  motivo_recusa: 'Acima da capacidade do tanque',
  codigo_bloqueio: 'capacidade_tanque',
};

export const CHAMADO_JSON = {
  id: 'abcdef12-0000-4000-8000-000000000001',
  categoria: 'Pneu',
  aberto_por: 'Pessoa Simulada A',
  status: 'aberto',
  responsavel: null,
  aberto_em: '2026-11-26T12:00:00.000Z',
};
