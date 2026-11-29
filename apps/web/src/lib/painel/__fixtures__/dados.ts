// Fixture sintética do C3 para os testes do painel (nada de dado real).
import type { LinhaBloqueio, LinhaGasto } from '../../indicadores/api';
import type { DadosPainel } from '../dados';
import { periodoDe } from '../periodo';

export const AGORA = new Date('2026-11-28T15:00:00Z');
export const EMP_A = '00000000-0000-4000-8000-0000000000a1';
export const EMP_B = '00000000-0000-4000-8000-0000000000b2';
export const FIL_1 = '00000000-0000-4000-8000-000000000f01';
export const FIL_2 = '00000000-0000-4000-8000-000000000f02';
export const DEP_S = '00000000-0000-4000-8000-0000000000d1';

const base: Omit<LinhaGasto, 'mes' | 'valor' | 'categoria'> = {
  empresa: 'Empresa A',
  empresaId: EMP_A,
  cidade: 'Cidade Um',
  filial: 'Filial Um',
  filialId: FIL_1,
  departamento: 'Serviços',
  departamentoId: DEP_S,
  combustivel: null,
  frota: 'propria',
  litros: null,
  quantidade: null,
};

export function gasto(mais: Partial<LinhaGasto>): LinhaGasto {
  return { ...base, mes: '2026-10', categoria: 'combustivel', valor: 0, ...mais };
}

export function bloqueio(mais: Partial<LinhaBloqueio>): LinhaBloqueio {
  return {
    mes: '2026-10',
    empresa: 'Empresa A',
    empresaId: EMP_A,
    cidade: 'Cidade Um',
    filial: 'Filial Um',
    filialId: FIL_1,
    departamento: 'Serviços',
    departamentoId: DEP_S,
    regra: 'media_km',
    regraRotulo: 'Média de km/l fora da faixa do veículo',
    veiculo: 'TST1A11',
    veiculoId: '00000000-0000-4000-8000-0000000000c1',
    condutor: 'Condutor Fictício',
    condutorId: '00000000-0000-4000-8000-0000000000e1',
    quantidade: 1,
    ...mais,
  };
}

/** 12 meses completos até out/2026 (agora = nov/2026). */
export function dadosFixture(mais: Partial<DadosPainel> = {}): DadosPainel {
  const periodo = periodoDe({}, AGORA);
  return {
    periodo,
    anterior: { de: '2024-11', ate: '2025-10' },
    gastos: {
      linhas: [
        gasto({ valor: 1000, litros: 200, quantidade: 4, combustivel: 'diesel' }),
        gasto({ mes: '2026-09', valor: 500, litros: 100, quantidade: 2, combustivel: 'gasolina' }),
        gasto({
          valor: 300,
          categoria: 'manutencao',
          frota: 'locada',
          filialId: FIL_2,
          filial: 'Filial Dois',
          empresaId: EMP_B,
          empresa: 'Empresa B',
        }),
        gasto({
          mes: '2026-09',
          valor: 200,
          categoria: 'locacao',
          frota: 'locada',
          departamento: null,
          departamentoId: null,
        }),
      ],
      origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'planilha' },
    },
    gastosAnterior: {
      linhas: [
        gasto({ mes: null, valor: 1000, categoria: 'combustivel' }),
        gasto({ mes: null, valor: 400, categoria: 'manutencao' }),
      ],
      origem: { combustivel: 'prime', manutencao: 'simulado', locacao: 'simulado' },
    },
    bloqueios: {
      linhas: [
        bloqueio({ quantidade: 3 }),
        bloqueio({
          mes: '2026-09',
          regra: 'capacidade_tanque',
          regraRotulo: 'Capacidade do tanque excedida',
          quantidade: 1,
          condutor: 'Sem condutor',
          condutorId: null,
        }),
      ],
    },
    bloqueiosAnterior: 6,
    opcoes: {
      empresas: [
        { id: EMP_A, codigo: 'amazonia', nome: 'Empresa A' },
        { id: EMP_B, codigo: 'araguaia', nome: 'Empresa B' },
      ],
      filiais: [
        {
          id: FIL_1,
          nome: 'Filial Um',
          unidadePrime: 'AMAZ01 - SERVICOS',
          cidade: 'Cidade Um',
          empresaId: EMP_A,
        },
        {
          id: FIL_2,
          nome: 'Filial Dois',
          unidadePrime: null,
          cidade: 'Cidade Dois',
          empresaId: EMP_B,
        },
      ],
      departamentos: [{ id: DEP_S, codigo: 'servicos', nome: 'Serviços' }],
    },
    empresas: {
      meses: 12,
      empresas: [
        {
          empresaId: EMP_A,
          empresa: 'Empresa A',
          veiculos: 10,
          ativos: 9,
          proprios: 6,
          locados: 4,
          condutores: 8,
          abastecimentos: 99,
          bloqueios: 1,
          gasto: 120000,
          mediaMensal: 10000,
        },
      ],
    },
    ...mais,
  };
}
