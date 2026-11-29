// Respostas da API (snake_case) usadas nos testes de /configuracoes.
export const REGRA_GERAL = {
  id: 'r0000000-0000-4000-8000-000000000001',
  escopo: 'geral',
  filial_id: null,
  veiculo_id: null,
  hora_inicio: '05:00:00',
  hora_fim: '21:00:00',
  fuso_horario: 'America/Cuiaba',
  intervalo_minimo_min: 120,
  max_por_dia: 3,
  faixas_km_l: { gasolina: { min: 9, max: 13 }, diesel: { min: 5, max: 13 } },
  ativo: true,
  versao: 4,
  atualizado_por: 'sub-ana',
  simulado: false,
  criado_em: '2026-11-01T10:00:00.000Z',
  atualizado_em: '2026-11-28T14:01:00.000Z',
};

export const REGRA_FILIAL = {
  ...REGRA_GERAL,
  id: 'r0000000-0000-4000-8000-000000000002',
  escopo: 'filial',
  filial_id: 'f0000000-0000-4000-8000-000000000001',
  hora_inicio: '06:00:00',
  versao: 1,
};

export const TANQUES = [
  {
    id: 't0000000-0000-4000-8000-000000000002',
    marca: 'Toyota',
    modelo: 'Hilux',
    capacidade_l: 80,
    veiculos: 12,
    simulado: false,
  },
  {
    id: 't0000000-0000-4000-8000-000000000001',
    marca: 'Fiat',
    modelo: 'Strada',
    capacidade_l: 55,
    veiculos: 1,
    simulado: false,
  },
];

export const MODELO = {
  id: 'm0000000-0000-4000-8000-000000000001',
  versao: 2,
  nome: 'Checklist semanal',
  fotos: [
    {
      id: 'ft2',
      posicao: 'traseira',
      rotulo: 'Traseira',
      instrucao: 'De trás',
      obrigatoria: false,
      ordem: 2,
    },
    {
      id: 'ft1',
      posicao: 'frente',
      rotulo: 'Frente',
      instrucao: 'De frente',
      obrigatoria: true,
      ordem: 1,
    },
  ],
  perguntas: [
    {
      codigo: 'luz_painel',
      rotulo: 'Alguma luz acesa no painel?',
      problema_quando: 'sim',
      abre_chamado: true,
      categoria_chamado: 'mecanica',
    },
    {
      codigo: 'estepe',
      rotulo: 'O estepe está no carro?',
      problema_quando: 'nao',
      abre_chamado: false,
      categoria_chamado: null,
    },
  ],
  itens: [{ codigo: 'pneus', rotulo: 'Pneus', bloco: 'externo' }],
};

export const SUBUNIDADES = [
  {
    id: 's0000000-0000-4000-8000-000000000002',
    tipo: 'centro_custo',
    codigo: 'cc_srv',
    nome: 'Serviços',
    pai_id: null,
    filial_id: null,
    ativo: true,
    veiculos: 30,
    simulado: false,
  },
  {
    id: 's0000000-0000-4000-8000-000000000001',
    tipo: 'centro_custo',
    codigo: 'cc_adm',
    nome: 'ADM',
    pai_id: null,
    filial_id: null,
    ativo: false,
    veiculos: 0,
    simulado: false,
  },
];
