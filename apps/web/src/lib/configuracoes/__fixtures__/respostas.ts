// Respostas SINTÉTICAS da API (snake_case) usadas nos testes de /configuracoes. Sem dado real.
import { modeloChecklistSchema, tanqueVeiculoSchema, versaoChecklistSchema } from '../api';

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
  atualizado_por_nome: 'Gestora Teste',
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

export const MODELO_ID = '7c000000-0000-4000-8000-000000000001';
export const VEICULO_ID = 'c1000000-0000-4000-8000-000000000005';

/** GET /checklist-modelos/configuracao (F14). */
export const MODELO = {
  id: MODELO_ID,
  codigo: 'c1-semanal',
  nome: 'Checklist semanal (C1)',
  versao: 3,
  atualizado_em: '2026-11-20T15:30:00.000Z',
  atualizado_por: 'seed',
  atualizado_por_nome: null,
  fotos: [
    {
      id: '7f000000-0000-4000-8000-000000000001',
      posicao: 'frente',
      rotulo: 'Frente',
      instrucao: 'Frente.',
      obrigatoria: true,
      ativo: true,
      ordem: 1,
      travada: false,
    },
    {
      id: '7f000000-0000-4000-8000-000000000004',
      posicao: 'traseira',
      rotulo: 'Traseira',
      instrucao: 'Traseira.',
      obrigatoria: true,
      ativo: true,
      ordem: 4,
      travada: false,
    },
    {
      id: '7f000000-0000-4000-8000-000000000005',
      posicao: 'painel_hodometro',
      rotulo: 'Painel (hodômetro)',
      instrucao: 'Painel.',
      obrigatoria: true,
      ativo: true,
      ordem: 5,
      travada: true,
    },
  ],
  perguntas: [
    {
      id: '7e000000-0000-4000-8000-000000000901',
      codigo: 'barulho_defeito',
      bloco: 'Perguntas da semana',
      rotulo: 'Algum barulho ou defeito?',
      tipo: 'sim_nao',
      ativo: true,
      abre_chamado: true,
      resposta_problema: 'sim',
      categoria_chamado: 'Motor',
      ordem: 1,
    },
    {
      id: '7e000000-0000-4000-8000-000000000903',
      codigo: 'pneus_bom_estado',
      bloco: 'Perguntas da semana',
      rotulo: 'Pneus em bom estado?',
      tipo: 'sim_nao',
      ativo: true,
      abre_chamado: false,
      resposta_problema: 'nao',
      categoria_chamado: null,
      ordem: 3,
    },
    {
      id: '7e000000-0000-4000-8000-000000000001',
      codigo: 'farol_esquerdo',
      bloco: 'Luzes e sinais',
      rotulo: 'Farol esquerdo',
      tipo: 'ok_nok',
      ativo: true,
      abre_chamado: false,
      resposta_problema: null,
      categoria_chamado: null,
      ordem: 1,
    },
    {
      id: '7e000000-0000-4000-8000-000000000002',
      codigo: 'gps',
      bloco: 'Documentos e cartões',
      rotulo: 'GPS',
      tipo: 'ok_nok',
      ativo: true,
      abre_chamado: false,
      resposta_problema: null,
      categoria_chamado: null,
      ordem: 6,
    },
  ],
};

/** GET /checklist-modelos/:codigo/versoes. */
export const VERSOES = [
  {
    id: MODELO_ID,
    versao: 3,
    ativo: true,
    atualizado_em: '2026-11-20T15:30:00.000Z',
    atualizado_por: 'sub-ana',
    atualizado_por_nome: 'Gestora Teste',
    resumo: ['Foto desligada: Traseira'],
  },
];

/** Item de GET /regras-abastecimento/tanques-veiculos. */
export const TANQUE_VEICULO = {
  veiculo_id: VEICULO_ID,
  placa: 'TST1A23',
  marca: 'Fiat',
  modelo: 'Strada',
  capacidade_veiculo_l: null,
  capacidade_modelo_l: 58,
  capacidade_efetiva_l: 58,
};

export const modelo = () => modeloChecklistSchema.parse(MODELO);
export const versoes = () => VERSOES.map((v) => versaoChecklistSchema.parse(v));
export const tanqueVeiculo = () => tanqueVeiculoSchema.parse(TANQUE_VEICULO);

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
