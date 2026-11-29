// Respostas sintéticas da API de importações (snake_case, contrato da issue #51). Nada aqui
// é dado real: nomes, unidades e números são inventados.
import type { Filial, Importacao, ResultadoEnvio } from '../api';

export const IMPORTACAO_JSON = {
  id: '11111111-1111-4111-8111-111111111111',
  fonte: 'planilha_pessoas',
  situacao: 'validada',
  arquivo_nome: 'base-ficticia.xlsx',
  sha256: 'abc123',
  competencia: null,
  linhas_total: 3,
  linhas_validas: 1,
  linhas_erro: 1,
  linhas_duplicadas: 0,
  erros: [{ linha: 3, mensagem: '[Pessoas] SITUAÇÃO inválida' }],
  enviado_por: 'ana.teste',
  criado_em: '2026-03-10T15:30:00.000Z',
};

export const PESSOA_JSON = {
  aba: 'Pessoas',
  linha: 2,
  nome: 'Pessoa Fictícia 0001',
  telefone: '+999 66 *****-1234',
  cnh: '*******1234',
  cnh_categoria: 'AB',
  cnh_validade: '2027-05-20',
  unidade: 'X01 - SERVICOS',
  unidade_codigo: 'X01',
  setor: 'Serviços',
  departamento: 'servicos',
  cargo: 'Técnico',
  ativo: true,
};

export const ENVIO_PESSOAS_JSON = {
  importacao: IMPORTACAO_JSON,
  previa: [PESSOA_JSON],
  erros: [{ aba: 'Pessoas', linha: 3, mensagens: ['SITUAÇÃO inválida'] }],
  avisos: ['linha 4 (aba Pessoas): unidade inexistente: AMAZ08; linha ignorada'],
  aplicada: false,
  aplicacao: null,
};

export const ORCAMENTO_JSON = {
  aba: '2026',
  linha: 12,
  competencia: '2026-01-01',
  area: 'servicos',
  area_nome: 'Serviços',
  categoria: 'manutencao_frota',
  origem: 'financeiro_local',
  previsto: 1500,
  realizado: null,
};

export const FROTA_JSON = {
  aba: 'AMAZONIA',
  linha: 5,
  empresa: 'amazonia',
  placa: 'TST1A11',
  filial_texto: 'Cidade Teste - Serviços',
  cidade: 'Cidade Teste',
  departamento: 'servicos',
  sinistrado: false,
  condutor: { nome: 'Condutor Fictício', cnh: '*******9876', cnh_validade: null },
  contrato: 'propria',
  uso: 'individual',
  tipo: null,
  marca: 'Marca',
  modelo: 'Modelo',
  ano: 2024,
};

export const UNIDADE_JSON = {
  aba: 'csv',
  linha: 2,
  unidade: 'X01 - SERVICOS',
  codigo: 'X01',
  cidade: 'Cidade Teste',
  uf: 'MT',
};

export const FILIAL_JSON = {
  id: '22222222-2222-4222-8222-222222222222',
  empresa_id: '33333333-3333-4333-8333-333333333333',
  nome: 'X01 - SERVICOS',
  cidade: 'Não informada',
  uf: 'MT',
  unidade_prime: 'X01 - SERVICOS',
  veiculos: 4,
  simulado: false,
  criado_em: '2026-01-01T00:00:00.000Z',
  atualizado_em: '2026-01-01T00:00:00.000Z',
};

export const EMPRESA_JSON = {
  id: '33333333-3333-4333-8333-333333333333',
  codigo: 'amazonia',
  nome: 'Empresa Teste',
  filiais: 1,
  veiculos: 4,
  simulado: true,
};

// --- já no formato do web (camelCase) -----------------------------------------------

export const importacao: Importacao = {
  id: IMPORTACAO_JSON.id,
  fonte: 'planilha_pessoas',
  situacao: 'validada',
  arquivoNome: 'base-ficticia.xlsx',
  sha256: 'abc123',
  competencia: null,
  linhasTotal: 3,
  linhasValidas: 1,
  linhasErro: 1,
  linhasDuplicadas: 0,
  erros: [{ linha: 3, mensagem: '[Pessoas] SITUAÇÃO inválida' }],
  enviadoPor: 'ana.teste',
  criadoEm: '2026-03-10T15:30:00.000Z',
};

export const resultadoPessoas: ResultadoEnvio = {
  importacao,
  previa: {
    fonte: 'planilha_pessoas',
    linhas: [
      {
        aba: 'Pessoas',
        linha: 2,
        nome: 'Pessoa Fictícia 0001',
        telefone: '+999 66 *****-1234',
        cnh: '*******1234',
        cnhCategoria: 'AB',
        cnhValidade: '2027-05-20',
        unidade: 'X01 - SERVICOS',
        unidadeCodigo: 'X01',
        setor: 'Serviços',
        departamento: 'servicos',
        cargo: 'Técnico',
        ativo: true,
      },
    ],
  },
  erros: [{ aba: 'Pessoas', linha: 3, mensagens: ['SITUAÇÃO inválida'] }],
  avisos: ['linha 4 (aba Pessoas): unidade inexistente: AMAZ08; linha ignorada'],
  aplicada: false,
  aplicacao: null,
};

export const resultadoSemValidas: ResultadoEnvio = {
  ...resultadoPessoas,
  importacao: { ...importacao, situacao: 'falhou', linhasValidas: 0 },
  previa: { fonte: 'planilha_pessoas', linhas: [] },
  avisos: [],
};

export const filial: Filial = {
  id: FILIAL_JSON.id,
  empresaId: FILIAL_JSON.empresa_id,
  nome: 'X01 - SERVICOS',
  cidade: 'Não informada',
  uf: 'MT',
  unidadePrime: 'X01 - SERVICOS',
};
