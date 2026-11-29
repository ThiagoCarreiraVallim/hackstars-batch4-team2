// Fixtures SINTÉTICAS do /campo (nada de dado real): respostas da API em snake_case, como a
// API devolve, e já convertidas pelos schemas de lib/campo/api.ts.
import {
  abastecimentoSchema,
  chamadoSchema,
  checklistSchema,
  condutorSchema,
  crlvSchema,
  postoSchema,
  regraSchema,
  revisaoSchema,
  semanaSchema,
  telefoneSchema,
  veiculoSchema,
  type CampoApi,
} from '../api';

export const CONDUTOR_ID = '00000000-0000-4000-8000-000000000001';
export const OUTRA_PESSOA_ID = '00000000-0000-4000-8000-000000000002';
export const VEICULO_ID = '00000000-0000-4000-8000-0000000000a1';
export const VEICULO2_ID = '00000000-0000-4000-8000-0000000000a2';
export const FILIAL_ID = '00000000-0000-4000-8000-0000000000f1';

/** Quarta, 26/11/2025 10:00 em Cuiabá (14:00 UTC). Prazo: sexta 28/11 17:00. */
export const AGORA = new Date('2025-11-26T14:00:00Z');

export const condutorJson = {
  id: CONDUTOR_ID,
  nome: 'Ana Teste Exemplo',
  cpf: '***.456.789-**',
  cnh: '*******8901',
  cnh_validade: '2026-03-10',
  filial_id: FILIAL_ID,
  filial: 'Cidade Teste',
  veiculos: [{ id: VEICULO_ID, placa: 'TST1A23' }],
  simulado: true,
};

export const veiculoJson = {
  id: VEICULO_ID,
  placa: 'TST1A23',
  marca: 'Marca',
  modelo: 'Picape Teste',
  ano: 2023,
  filial_id: FILIAL_ID,
  condutor_id: CONDUTOR_ID,
  situacao: 'ativo',
  km_atual: 84_290,
  combustivel: 'flex',
  capacidade_tanque_l: 55,
  contrato: 'proprio',
  prime: {
    vinculo: 'proprio',
    saldo_contratado: 1000,
    saldo_restante: 400,
    atualizado_em: '2025-11-26T12:00:00Z',
  },
  simulado: true,
};

export const veiculo2Json = {
  ...veiculoJson,
  id: VEICULO2_ID,
  placa: 'TST4B56',
  modelo: 'Sedan Teste',
  combustivel: 'diesel',
  prime: null,
};

export const semanaJson = (status = 'pendente', veiculoId = VEICULO_ID) => ({
  veiculo_id: veiculoId,
  placa: veiculoId === VEICULO_ID ? 'TST1A23' : 'TST4B56',
  modelo: 'Picape Teste',
  departamento: 'Serviços',
  usuarios: [
    { pessoa_id: CONDUTOR_ID, nome: 'Ana Teste Exemplo' },
    { pessoa_id: OUTRA_PESSOA_ID, nome: 'João Exemplo' },
  ],
  status,
  prazo: '2025-11-28T21:00:00Z',
  ultimo_checklist_em: '2025-11-21T11:00:00Z',
  aprovacao_ate: status === 'em_aprovacao' ? '2025-11-26T14:10:00Z' : null,
  checklist_id: null,
  fotos_refazer: [],
});

export const checklistJson = (n: number, revisao = 'aprovado') => ({
  id: `00000000-0000-4000-8000-0000000000c${n}`,
  realizado_em: `2025-11-${String(21 - n * 7 + 7).padStart(2, '0')}T11:00:00Z`,
  km: 84_000 - n * 300,
  revisao,
});

export const abastecimentoJson = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-0000000000b${n}`,
  veiculo_id: VEICULO_ID,
  condutor_id: CONDUTOR_ID,
  ocorrido_em: `2025-11-${String(20 + n).padStart(2, '0')}T13:00:00Z`,
  posto: `Posto Teste ${n}`,
  cidade: 'Cidade Teste',
  litros: 40,
  valor: 236,
  preco_litro: 5.9,
  km: 84_000 + n * 100,
  combustivel: 'etanol',
  produto_prime: 'ETANOL COMUM',
  status: 'aprovado',
  motivo_recusa: null,
  codigo_bloqueio: null,
  mensagem_prime: null,
  simulado: true,
  ...extra,
});

export const postoJson = (n: number, precos: { produto: string; preco: number }[]) => ({
  id: `00000000-0000-4000-8000-0000000000d${n}`,
  nome: `Posto Teste ${n}`,
  endereco: `Av. Exemplo, ${n}00`,
  bairro: 'Centro',
  cidade: 'Cidade Teste',
  uf: 'MT',
  latitude: n === 3 ? null : -11.86 + n / 100,
  longitude: n === 3 ? null : -55.5 + n / 100,
  precos: precos.map((p) => ({ ...p, atualizado_em: '2025-11-26T10:00:00Z' })),
  simulado: false,
});

export const regraJson = {
  hora_inicio: '06:00',
  hora_fim: '22:00',
  intervalo_minimo_min: 120,
  max_por_dia: 2,
  simulado: true,
};

/** Resposta de GET /veiculos/:id/crlv: liberado e com arquivo. */
export const crlvJson = (extra: Record<string, unknown> = {}) => ({
  documento_id: '00000000-0000-4000-8000-0000000000e1',
  vencimento: '2026-10-31',
  situacao_vencimento: 'em_dia',
  exercicio: '2025',
  liberado: true,
  enviado_em: '2025-11-01T12:00:00.000Z',
  sha256: 'a'.repeat(64),
  mimetype: 'application/pdf',
  ...extra,
});

export const revisaoJson = (extra: Record<string, unknown> = {}) => ({
  id: '00000000-0000-4000-8000-0000000000e2',
  descricao: 'Revisão 90 mil',
  km_previsto: 90_000,
  data_prevista: null,
  realizada: false,
  ...extra,
});

export const chamadoJson = (n: number, extra: Record<string, unknown> = {}) => ({
  id: `00000000-0000-4000-8000-00000000c0${n}0`,
  veiculo_id: VEICULO_ID,
  aberto_por: CONDUTOR_ID,
  categoria: 'Pneu',
  status: 'aberto',
  sla_horas: 72,
  responsavel: null,
  descricao: 'Pneu dianteiro murcho',
  aberto_em: `2025-11-2${n}T12:00:00Z`,
  resolvido_em: null,
  tem_foto: true,
  simulado: true,
  ...extra,
});

export const telefoneJson = (n: number, principal = false) => ({
  id: `00000000-0000-4000-8000-0000000000f${n}`,
  telefone: `+556599990000${n}`,
  principal,
});

export const condutor = condutorSchema.parse(condutorJson);
export const veiculo = veiculoSchema.parse(veiculoJson);
export const veiculo2 = veiculoSchema.parse(veiculo2Json);
export const semana = (status?: string, veiculoId?: string) =>
  semanaSchema.parse(semanaJson(status, veiculoId));
export const checklist = (n: number, revisao?: string) =>
  checklistSchema.parse(checklistJson(n, revisao));
export const abastecimento = (n: number, extra?: Record<string, unknown>) =>
  abastecimentoSchema.parse(abastecimentoJson(n, extra));
export const posto = (n: number, precos: { produto: string; preco: number }[]) =>
  postoSchema.parse(postoJson(n, precos));
export const regra = regraSchema.parse(regraJson);
export const crlvMeta = (extra?: Record<string, unknown>) => crlvSchema.parse(crlvJson(extra));
export const revisao = (extra?: Record<string, unknown>) => revisaoSchema.parse(revisaoJson(extra));
export const chamado = (n: number, extra?: Record<string, unknown>) =>
  chamadoSchema.parse(chamadoJson(n, extra));
export const telefone = (n: number, principal?: boolean) =>
  telefoneSchema.parse(telefoneJson(n, principal));

/** API falsa: cada método devolve a fixture; sobrescreva o que o teste precisa. */
export function apiFalsa(sobrescrever: Partial<Record<keyof CampoApi, unknown>> = {}): CampoApi {
  const base = {
    me: async () => ({ condutorId: CONDUTOR_ID, filialId: FILIAL_ID, nome: 'Ana' }),
    condutor: async () => condutor,
    veiculosDoCondutor: async () => [veiculo],
    veiculo: async () => veiculo,
    semana: async (id: string) => [semana('pendente', id)],
    checklists: async () => [checklist(1), checklist(2)],
    abastecimentos: async () => [abastecimento(1), abastecimento(2)],
    postos: async () => [],
    regraVigente: async () => regra,
    crlv: async () => crlvMeta(),
    revisoes: async () => [revisao()],
    chamados: async () => [chamado(1)],
    criarChamado: async () => chamado(1),
    telefones: async () => [telefone(1, true)],
    cotaPessoa: async () => null,
  };
  return { ...base, ...sobrescrever } as unknown as CampoApi;
}
