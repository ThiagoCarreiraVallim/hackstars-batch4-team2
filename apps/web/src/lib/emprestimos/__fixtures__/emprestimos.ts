// Respostas sintéticas da API de empréstimos (snake_case, como a API manda). Nomes e placas
// fictícios.
import { detalheSchema, emprestimoSchema, tarefaSchema, type Detalhe } from '../api';

export const IDS = {
  emp: '9c000000-0000-4000-8000-000000000001',
  sinop: 'f1000000-0000-4000-8000-000000000001',
  sorriso: 'f1000000-0000-4000-8000-000000000002',
  comercial: 'd1000000-0000-4000-8000-000000000001',
  servicos: 'd1000000-0000-4000-8000-000000000002',
  pecas: 'd1000000-0000-4000-8000-000000000003',
  strada: 'a1000000-0000-4000-8000-000000000001',
  carlos: 'b1000000-0000-4000-8000-000000000005',
  joao: 'b1000000-0000-4000-8000-000000000004',
} as const;

export const EMPRESTIMO_JSON = {
  id: IDS.emp,
  codigo: 'EMP-0001',
  criado_em: '2025-11-27T16:00:00.000Z',
  veiculo: { id: IDS.strada, placa: 'TST1A11', modelo: 'Strada' },
  filial: { id: IDS.sinop, nome: 'Sinop' },
  departamento_origem: { id: IDS.comercial, nome: 'Comercial' },
  filial_destino: { id: IDS.sinop, nome: 'Sinop' },
  departamento_destino: { id: IDS.servicos, nome: 'Serviços' },
  solicitante: { id: 'u1', nome: 'Marta Silva' },
  condutor: { id: IDS.carlos, nome: 'Carlos Dias' },
  dias: 3,
  motivo: 'Atendimento em campo',
  situacao: 'solicitado',
  motivo_recusa: null,
  problema_novo: false,
  saida_executor: null,
  devolucao_executor: null,
  devolucao_prevista_em: null,
  acoes_permitidas: ['autorizar', 'recusar', 'cancelar'],
};

export const emprestimo = (extra: Partial<Record<keyof typeof EMPRESTIMO_JSON, unknown>> = {}) =>
  emprestimoSchema.parse({ ...EMPRESTIMO_JSON, ...extra });

const lado = (extra = {}) => ({
  feito_em: null,
  por: null,
  responsavel: 'gestor do Comercial',
  km: null,
  nivel_combustivel: null,
  fotos: 0,
  problemas: [],
  observacoes: null,
  checklist_id: null,
  ...extra,
});

export const DETALHE_JSON = {
  ...EMPRESTIMO_JSON,
  situacao: 'devolvido',
  problema_novo: true,
  acoes_permitidas: [],
  saida: lado({
    feito_em: '2025-11-27T17:00:00.000Z',
    por: 'João Lima',
    responsavel: 'Paulo Souza',
    km: 12_400,
    nivel_combustivel: 'C',
    fotos: 2,
  }),
  devolucao: lado({
    feito_em: '2025-11-30T17:00:00.000Z',
    por: 'Carlos Dias',
    responsavel: 'Marta Silva',
    km: 12_798,
    nivel_combustivel: '1/2',
    fotos: 2,
    problemas: ['Pneus em bom estado?'],
    observacoes: 'Pneu gasto',
  }),
  diferenca: { km_rodados: 398, combustivel: 'C → 1/2', problemas_novos: ['Pneus em bom estado?'] },
  historico: [
    { ocorrido_em: '2025-11-27T16:00:00.000Z', texto: 'Pedido por Marta (Serviços) para 3 dias.' },
  ],
};

export const detalhe = (): Detalhe => ({
  ...emprestimoSchema.parse(DETALHE_JSON),
  ...detalheSchema.parse(DETALHE_JSON),
});

export const VEICULOS_JSON = [
  {
    id: IDS.strada,
    placa: 'TST1A11',
    modelo: 'Strada',
    filial: { id: IDS.sinop, nome: 'Sinop' },
    departamento: { id: IDS.comercial, nome: 'Comercial' },
    bloqueado: false,
  },
  {
    id: 'a1000000-0000-4000-8000-000000000002',
    placa: 'TST2B22',
    modelo: 'Toro',
    filial: { id: IDS.sinop, nome: 'Sinop' },
    departamento: { id: IDS.pecas, nome: 'Peças' },
    bloqueado: true,
  },
  {
    id: 'a1000000-0000-4000-8000-000000000003',
    placa: 'TST3C33',
    modelo: 'Saveiro',
    filial: { id: IDS.sorriso, nome: 'Lucas do Rio Verde' },
    departamento: { id: IDS.comercial, nome: 'Comercial' },
    bloqueado: false,
  },
];

export const TAREFA_JSON = {
  emprestimo_id: IDS.emp,
  codigo: 'EMP-0002',
  etapa: 'saida',
  veiculo: { id: IDS.strada, placa: 'TST1A11', modelo: 'Strada', km_atual: 12_345 },
  departamento_origem: 'Comercial',
  departamento_destino: 'Serviços',
  responsavel: 'Marta Silva',
  km_minimo: 12_345,
  fotos_exigidas: [
    { posicao: 'frente', rotulo: 'Frente', instrucao: 'De frente' },
    { posicao: 'traseira', rotulo: 'Traseira', instrucao: 'De trás' },
  ],
  perguntas: [
    { codigo: 'dano_lataria', rotulo: 'Algum dano novo na lataria?' },
    { codigo: 'pneus_ok', rotulo: 'Pneus em bom estado?' },
  ],
};

export const tarefa = (extra: Partial<Record<keyof typeof TAREFA_JSON, unknown>> = {}) =>
  tarefaSchema.parse({ ...TAREFA_JSON, ...extra });
