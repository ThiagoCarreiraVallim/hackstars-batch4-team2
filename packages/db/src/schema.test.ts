import {
  ABASTECIMENTO_STATUS,
  ATENDIMENTO_SITUACOES,
  CARTAO_ACOES,
  CARTAO_STATUS,
  CHAMADO_STATUS,
  CHECKLIST_CATEGORIAS,
  CHECKLIST_ITEM_TIPOS,
  COMBUSTIVEIS,
  CONTRATO_TIPOS,
  DOCUMENTO_TIPOS,
  EMPRESAS,
  FECHAMENTO_SITUACOES,
  IMPORTACAO_FONTES,
  IMPORTACAO_SITUACOES,
  KM_FONTES,
  MANUTENCAO_TIPOS,
  MULTA_STATUS,
  NIVEIS_COMBUSTIVEL,
  ORCAMENTO_CATEGORIAS,
  ORCAMENTO_ORIGENS,
  ORDEM_SERVICO_SITUACOES,
  ORDEM_SERVICO_TIPOS,
  ORIGENS,
  ORIGENS_DADO,
  PAPEIS,
  PRIORIDADES,
  PRODUTOS_POSTO,
  REGRA_ESCOPOS,
  REVISAO_SITUACOES,
  SUBUNIDADE_TIPOS,
  UTILIZACAO_TIPOS,
  VALIDACAO_IA_SITUACOES,
  VEICULO_SITUACOES,
  VEICULO_TIPOS,
  VEICULO_USOS,
  VINCULOS_PRIME,
} from '@frota/domain';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import * as schema from './schema';

describe('schema do banco × domínio', () => {
  it.each([
    ['contrato_tipo', schema.contratoTipo.enumValues, CONTRATO_TIPOS],
    ['veiculo_situacao', schema.veiculoSituacao.enumValues, VEICULO_SITUACOES],
    ['chamado_status', schema.chamadoStatus.enumValues, CHAMADO_STATUS],
    ['prioridade', schema.prioridade.enumValues, PRIORIDADES],
    ['manutencao_tipo', schema.manutencaoTipo.enumValues, MANUTENCAO_TIPOS],
    ['multa_status', schema.multaStatus.enumValues, MULTA_STATUS],
    ['documento_tipo', schema.documentoTipo.enumValues, DOCUMENTO_TIPOS],
    ['papel', schema.papel.enumValues, PAPEIS],
    ['origem', schema.origem.enumValues, ORIGENS],
    ['combustivel', schema.combustivel.enumValues, COMBUSTIVEIS],
    ['cartao_status', schema.cartaoStatus.enumValues, CARTAO_STATUS],
    ['abastecimento_status', schema.abastecimentoStatus.enumValues, ABASTECIMENTO_STATUS],
    ['atendimento_situacao', schema.atendimentoSituacao.enumValues, ATENDIMENTO_SITUACOES],
    ['nivel_combustivel', schema.nivelCombustivel.enumValues, NIVEIS_COMBUSTIVEL],
    ['utilizacao_tipo', schema.utilizacaoTipo.enumValues, UTILIZACAO_TIPOS],
    ['km_fonte', schema.kmFonte.enumValues, KM_FONTES],
    ['checklist_categoria', schema.checklistCategoria.enumValues, CHECKLIST_CATEGORIAS],
    ['checklist_item_tipo', schema.checklistItemTipo.enumValues, CHECKLIST_ITEM_TIPOS],
    ['validacao_ia_situacao', schema.validacaoIaSituacao.enumValues, VALIDACAO_IA_SITUACOES],
    ['revisao_situacao', schema.revisaoSituacao.enumValues, REVISAO_SITUACOES],
    ['subunidade_tipo', schema.subunidadeTipo.enumValues, SUBUNIDADE_TIPOS],
    ['ordem_servico_tipo', schema.ordemServicoTipo.enumValues, ORDEM_SERVICO_TIPOS],
    ['ordem_servico_situacao', schema.ordemServicoSituacao.enumValues, ORDEM_SERVICO_SITUACOES],
    ['regra_escopo', schema.regraEscopo.enumValues, REGRA_ESCOPOS],
    ['importacao_fonte', schema.importacaoFonte.enumValues, IMPORTACAO_FONTES],
    ['importacao_situacao', schema.importacaoSituacao.enumValues, IMPORTACAO_SITUACOES],
    ['fechamento_situacao', schema.fechamentoSituacao.enumValues, FECHAMENTO_SITUACOES],
    ['cartao_acao', schema.cartaoAcao.enumValues, CARTAO_ACOES],
    ['empresa_codigo', schema.empresaCodigo.enumValues, EMPRESAS],
    ['veiculo_uso', schema.veiculoUso.enumValues, VEICULO_USOS],
    ['veiculo_tipo', schema.veiculoTipo.enumValues, VEICULO_TIPOS],
    ['orcamento_categoria', schema.orcamentoCategoria.enumValues, ORCAMENTO_CATEGORIAS],
    ['orcamento_origem', schema.orcamentoOrigem.enumValues, ORCAMENTO_ORIGENS],
    ['origem_dado', schema.origemDado.enumValues, ORIGENS_DADO],
    ['vinculo_prime', schema.vinculoPrime.enumValues, VINCULOS_PRIME],
    ['produto_posto', schema.produtoPosto.enumValues, PRODUTOS_POSTO],
  ])('enum %s igual ao domínio', (_nome, banco, dominio) => {
    expect(banco).toEqual([...dominio]);
  });

  it('departamentos.codigo é texto único (não é mais enum) e o nome é único sem caixa', () => {
    expect(schema.departamentos.codigo.columnType).toBe('PgText');
    expect(schema.departamentos.codigo.isUnique).toBe(true);
    const { indexes } = getTableConfig(schema.departamentos);
    expect(indexes.map((i) => i.config.name)).toContain('departamentos_nome_uq');
  });

  it('usuario_departamentos tem PK composta e condutores.departamento_id existe', () => {
    const { primaryKeys } = getTableConfig(schema.usuarioDepartamentos);
    expect(primaryKeys[0]!.columns.map((c) => c.name).sort()).toEqual([
      'departamentoId',
      'usuarioId',
    ]);
    expect(schema.condutores.departamentoId.notNull).toBe(false);
  });

  it('registros gravados pelo agente têm id_mensagem único (idempotência)', () => {
    for (const tabela of [
      schema.atendimentos,
      schema.chamados,
      schema.checklists,
      schema.utilizacoes,
      schema.registrosKm,
      schema.comprovantesAbastecimento,
    ]) {
      expect(tabela.idMensagem.isUnique, getTableConfig(tabela).name).toBe(true);
    }
  });
});
