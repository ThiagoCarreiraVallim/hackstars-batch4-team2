import {
  ABASTECIMENTO_STATUS,
  ATENDIMENTO_SITUACOES,
  CARTAO_ACOES,
  CARTAO_STATUS,
  CHAMADO_STATUS,
  CHECKLIST_CATEGORIAS,
  CHECKLIST_ITEM_TIPOS,
  CHECKLIST_PRAZO_SITUACOES,
  COMBUSTIVEIS,
  CONTRATO_TIPOS,
  DOCUMENTO_TIPOS,
  EVIDENCIA_TIPOS,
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
  PAPEIS_BANCO,
  PRIORIDADES,
  ORIGENS_PRECO,
  PRODUTOS_POSTO,
  SELOS_POSTO,
  EMPRESTIMO_SITUACOES,
  TIPOS_RESUMO,
  KINDS_WIDGET,
  VISUAIS_GRAFICO,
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
    ['evidencia_tipo', schema.evidenciaTipo.enumValues, EVIDENCIA_TIPOS],
    ['manutencao_tipo', schema.manutencaoTipo.enumValues, MANUTENCAO_TIPOS],
    ['multa_status', schema.multaStatus.enumValues, MULTA_STATUS],
    ['documento_tipo', schema.documentoTipo.enumValues, DOCUMENTO_TIPOS],
    // #127: os valores legados (financeiro, prestador, admin_ti) ficam no enum, sem uso
    ['papel', schema.papel.enumValues, PAPEIS_BANCO],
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
    [
      'checklist_prazo_situacao',
      schema.checklistPrazoSituacao.enumValues,
      CHECKLIST_PRAZO_SITUACOES,
    ],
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
    ['origem_preco', schema.origemPreco.enumValues, ORIGENS_PRECO],
    ['selo_posto', schema.seloPosto.enumValues, SELOS_POSTO],
    ['emprestimo_situacao', schema.emprestimoSituacao.enumValues, EMPRESTIMO_SITUACOES],
    ['resumo_tipo', schema.resumoTipo.enumValues, TIPOS_RESUMO],
    ['dashboard_widget_kind', schema.dashboardWidgetKind.enumValues, KINDS_WIDGET],
    // texto com CHECK (#134), não enum: a lista do CHECK é a mesma do domínio
    ['dashboard_widgets.visual', schema.VISUAIS_WIDGET, VISUAIS_GRAFICO],
  ])('enum %s igual ao domínio', (_nome, banco, dominio) => {
    expect(banco).toEqual([...dominio]);
  });

  it('departamentos.codigo é texto (C4: departamentos editáveis, sem enum fixo)', () => {
    expect(schema.departamentos.codigo.getSQLType()).toBe('text');
    expect(schema.departamentos.codigo.isUnique).toBe(true);
    expect(schema.departamentos.ativo.default).toBe(true);
    const indices = getTableConfig(schema.departamentos).indexes.map((i) => i.config.name);
    expect(indices).toContain('departamentos_nome_uq');
  });

  it('usuario_departamentos tem PK composta e cascata no usuário', () => {
    const config = getTableConfig(schema.usuarioDepartamentos);
    expect(config.primaryKeys[0]?.columns.map((c) => c.name)).toEqual([
      'usuarioId',
      'departamentoId',
    ]);
    expect(config.foreignKeys.map((f) => f.onDelete)).toContain('cascade');
  });

  it('visoes_salvas: nome único por pessoa (sem caixa) e cascata no usuário', () => {
    const config = getTableConfig(schema.visoesSalvas);
    expect(config.indexes.map((i) => i.config.name)).toEqual(
      expect.arrayContaining(['visoes_salvas_usuario_nome_uq', 'visoes_salvas_usuario_idx']),
    );
    expect(
      config.indexes.find((i) => i.config.name === 'visoes_salvas_usuario_nome_uq')?.config.unique,
    ).toBe(true);
    expect(config.foreignKeys.map((f) => f.onDelete)).toEqual(['cascade']);
    expect(config.checks.map((c) => c.name)).toContain('visoes_salvas_nome_ck');
    expect(schema.visoesSalvas.config.notNull).toBe(true);
  });

  it('dashboards: nome único por pessoa, compartilhado por papel, widgets em cascata', () => {
    const d = getTableConfig(schema.dashboards);
    expect(d.indexes.map((i) => i.config.name)).toEqual(
      expect.arrayContaining([
        'dashboards_usuario_nome_uq',
        'dashboards_usuario_idx',
        'dashboards_compartilhado_idx',
      ]),
    );
    expect(d.foreignKeys.map((f) => f.onDelete)).toEqual(['cascade']);
    expect(d.checks.map((c) => c.name)).toEqual(['dashboards_nome_ck']);
    expect(schema.dashboards.compartilhadoCom.notNull).toBe(true);
    const w = getTableConfig(schema.dashboardWidgets);
    expect(w.foreignKeys.map((f) => f.onDelete)).toEqual(['cascade']);
    expect(w.checks.map((c) => c.name).sort()).toEqual([
      'dashboard_widgets_posicao_ck',
      'dashboard_widgets_titulo_ck',
      'dashboard_widgets_visual_ck',
    ]);
    expect(schema.dashboardWidgets.argumentos.notNull).toBe(true);
    // #134: sem tipo salvo = o padrão do cartão
    expect(schema.dashboardWidgets.visual.notNull).toBe(false);
    expect(schema.dashboardWidgets.visual.getSQLType()).toBe('text');
  });

  it('assistente_conversas: por dono, mais recente primeiro, cascata no usuário', () => {
    const config = getTableConfig(schema.assistenteConversas);
    const indice = config.indexes.find((i) => i.config.name === 'assistente_conversas_usuario_idx');
    expect(indice?.config.columns.map((c) => ('name' in c ? c.name : ''))).toEqual([
      'usuarioId',
      'atualizadoEm',
    ]);
    expect(config.foreignKeys.map((f) => f.onDelete)).toEqual(['cascade']);
    expect(config.checks.map((c) => c.name)).toEqual(['assistente_conversas_titulo_ck']);
    expect(schema.assistenteConversas.titulo.notNull).toBe(true);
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
