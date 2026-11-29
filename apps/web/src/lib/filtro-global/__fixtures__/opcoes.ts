// Opções do filtro global inventadas para os testes (duas empresas, três unidades, dois setores).
import type { OpcoesFiltroGlobal } from '../cascata';

export const AMAZ = 'e1000000-0000-4000-8000-000000000001';
export const ARAG = 'e2000000-0000-4000-8000-000000000002';
export const SORRISO = 'f1000000-0000-4000-8000-000000000001';
export const SINOP = 'f2000000-0000-4000-8000-000000000002';
export const PALMAS = 'f3000000-0000-4000-8000-000000000003';
export const OPERACAO = 'd1000000-0000-4000-8000-000000000001';
export const COMERCIAL = 'd2000000-0000-4000-8000-000000000002';

export const OPCOES: OpcoesFiltroGlobal = {
  empresas: [
    { id: AMAZ, nome: 'Amazônia' },
    { id: ARAG, nome: 'Araguaia' },
  ],
  unidades: [
    { id: SORRISO, nome: 'Filial Sorriso', cidade: 'Sorriso', codigo: 'AMAZ03', empresaId: AMAZ },
    { id: SINOP, nome: 'Filial Sinop', cidade: 'Sinop', codigo: 'AMAZ04', empresaId: AMAZ },
    { id: PALMAS, nome: 'Filial Palmas', cidade: '', codigo: null, empresaId: ARAG },
  ],
  setores: [
    { id: OPERACAO, nome: 'Operação' },
    { id: COMERCIAL, nome: 'Comercial' },
  ],
  travado: false,
};

export const GESTOR: OpcoesFiltroGlobal = {
  ...OPCOES,
  empresas: [{ id: AMAZ, nome: 'Amazônia' }],
  unidades: [OPCOES.unidades[0]!],
  setores: [{ id: OPERACAO, nome: 'Operação' }],
  travado: true,
};
