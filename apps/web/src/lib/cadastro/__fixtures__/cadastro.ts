// Dados simulados das telas do /cadastro (nomes e celulares inventados).
import type { ListaPessoas, ListaVeiculos, PessoaCadastro, VeiculoCadastro } from '../api';

export const FILIAL = 'f0000000-0000-4000-8000-00000000000a';
export const SETOR = 'a0000000-0000-4000-8000-000000000001';

export const pessoa: PessoaCadastro = {
  id: 'c0000000-0000-4000-8000-000000000001',
  nome: 'João Simulado',
  cargo: 'Técnico',
  papel: 'condutor',
  nivel: 'Operação',
  filialId: FILIAL,
  filial: 'Sinop',
  setorId: SETOR,
  setor: 'Serviços',
  celulares: ['(65) •••••-0001'],
  cnhValidade: '01/2026',
  cnhVencida: true,
  semCelular: false,
  situacao: 'ativo',
  temAcesso: true,
  aviso: undefined,
};

export const veiculo: VeiculoCadastro = {
  id: 'd0000000-0000-4000-8000-000000000001',
  placa: 'ABC1D23',
  marca: 'Fiat',
  modelo: 'Strada',
  tipo: 'caminhonete',
  combustivel: 'flex',
  capacidadeTanqueL: 55,
  filialId: FILIAL,
  filial: 'Sinop',
  setorId: null,
  setor: null,
  frota: 'locada',
  contrato: 'localiza',
  kmAtual: 12000,
  condutorId: null,
  condutor: null,
  cotaLitrosMes: null,
  crlvDisponivel: true,
  crlvValidade: '10/2027',
  situacao: 'ativo',
};

export const listaPessoas: ListaPessoas = {
  itens: [
    pessoa,
    {
      ...pessoa,
      id: 'p2',
      nome: 'Maria Simulada',
      celulares: [],
      semCelular: true,
      cnhVencida: false,
    },
  ],
  total: 2,
  pagina: 1,
  porPagina: 25,
  pendencias: { semCelular: 1, cnhVencida: 1, comPendencia: 2 },
};

export const listaVeiculos: ListaVeiculos = {
  itens: [
    veiculo,
    { ...veiculo, id: 'v2', placa: 'XYZ1234', frota: 'propria', crlvDisponivel: false },
  ],
  total: 30,
  pagina: 1,
  porPagina: 25,
};

export const filiais = [{ id: FILIAL, nome: 'Sinop' }];
export const setores = [{ id: SETOR, nome: 'Serviços', filialId: FILIAL }];
/** C4: departamentos ativos (setores do gestor de filial). */
export const setoresGestor = [{ id: 'd0000000-0000-4000-8000-000000000001', nome: 'Peças' }];
