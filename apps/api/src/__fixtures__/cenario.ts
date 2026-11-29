// IDs do cenário da demo do agente (iguais a packages/db/src/seed-cenario.ts). SIMULADO.
import type { LinhaPessoa } from '../pessoas/pessoas.repositorio';
import { FILIAL_SINOP } from './veiculos';

const id = (prefixo: string, n: number) =>
  `${prefixo.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const PESSOAS = {
  joao: id('c0', 1),
  maria: id('c0', 2),
  carlos: id('c0', 3),
  ana: id('c0', 4),
  lucas: id('c0', 5),
  thiago: id('c0', 6),
} as const;

export const VEICULOS = {
  hilux: id('c1', 1),
  strada: id('c1', 2),
  polo: id('c1', 5),
  uno: id('c1', 6),
} as const;

export const MODELO_C1 = '7c000000-0000-4000-8000-000000000001';
export const NAO_EXISTE = '00000000-0000-4000-8000-000000000999';

const agora = new Date('2026-11-01T12:00:00Z');

export const THIAGO: LinhaPessoa = {
  id: PESSOAS.thiago,
  nome: 'Thiago Vallim',
  cpf: '16899535009',
  cnh: '06677889900',
  cnhValidade: new Date('2030-08-15T00:00:00Z'),
  filialId: FILIAL_SINOP,
  departamentoId: null,
  telefone: '5566999990004',
  email: null,
  papel: 'condutor',
  exigirDocumentacao: false,
  cotaLitrosMes: null,
  cadastroBloqueado: false,
  motivoBloqueio: null,
  ativo: true,
  cnhCategoria: 'B',
  subunidadeId: null,
  empresaId: null,
  codigoPrime: null,
  chaveAnonima: null,
  cargo: null,
  origemDado: 'simulado',
  simulado: true,
  criadoEm: agora,
  atualizadoEm: agora,
};
