import {
  CHAMADO_STATUS,
  CONTRATO_TIPOS,
  DEPARTAMENTOS,
  DOCUMENTO_TIPOS,
  MANUTENCAO_TIPOS,
  MULTA_STATUS,
  PRIORIDADES,
  VEICULO_SITUACOES,
} from '@frota/domain';
import { describe, expect, it } from 'vitest';
import * as schema from './schema';

describe('schema do banco × domínio', () => {
  it.each([
    ['contrato_tipo', schema.contratoTipo.enumValues, CONTRATO_TIPOS],
    ['veiculo_situacao', schema.veiculoSituacao.enumValues, VEICULO_SITUACOES],
    ['departamento_codigo', schema.departamentoCodigo.enumValues, DEPARTAMENTOS],
    ['chamado_status', schema.chamadoStatus.enumValues, CHAMADO_STATUS],
    ['prioridade', schema.prioridade.enumValues, PRIORIDADES],
    ['manutencao_tipo', schema.manutencaoTipo.enumValues, MANUTENCAO_TIPOS],
    ['multa_status', schema.multaStatus.enumValues, MULTA_STATUS],
    ['documento_tipo', schema.documentoTipo.enumValues, DOCUMENTO_TIPOS],
  ])('enum %s igual ao domínio', (_nome, banco, dominio) => {
    expect(banco).toEqual([...dominio]);
  });
});
