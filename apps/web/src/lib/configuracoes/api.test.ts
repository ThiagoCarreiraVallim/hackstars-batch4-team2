import { describe, expect, it } from 'vitest';
import {
  MODELO,
  REGRA_GERAL,
  SUBUNIDADES,
  TANQUES,
  TANQUE_VEICULO,
  VERSOES,
} from './__fixtures__/respostas';
import {
  TIPOS_SUBUNIDADE_TELA,
  TIPO_SUBUNIDADE_ROTULOS,
  listaTanquesVeiculosSchema,
  modeloChecklistSchema,
  regraSchema,
  subunidadeSchema,
  tanqueSchema,
  versaoChecklistSchema,
} from './api';

describe('contratos de /configuracoes', () => {
  it('regra em camelCase, com hora HH:MM', () => {
    const r = regraSchema.parse(REGRA_GERAL);
    expect(r).toMatchObject({
      escopo: 'geral',
      horaInicio: '05:00',
      horaFim: '21:00',
      intervaloMinimoMin: 120,
      maxPorDia: 3,
      versao: 4,
    });
    expect(r.atualizadoEm).toBeInstanceOf(Date);
    expect(r.faixasKmL.etanol).toBeUndefined();
    expect(r).toMatchObject({ atualizadoPor: 'sub-ana', atualizadoPorNome: 'Gestora Teste' });
    // API sem os campos de autor (versão anterior): null
    const { atualizado_por: _a, atualizado_por_nome: _b, ...semAutor } = REGRA_GERAL;
    expect(regraSchema.parse(semAutor)).toMatchObject({
      atualizadoPor: null,
      atualizadoPorNome: null,
    });
  });

  it('tanque, modelo de checklist e subunidade', () => {
    expect(tanqueSchema.parse(TANQUES[0])).toMatchObject({ modelo: 'Hilux', capacidadeL: 80 });
    const m = modeloChecklistSchema.parse(MODELO);
    expect(m).toMatchObject({ codigo: 'c1-semanal', versao: 3, atualizadoPorNome: null });
    expect(m.fotos.at(-1)).toMatchObject({ posicao: 'painel_hodometro', travada: true });
    expect(m.perguntas[0]).toMatchObject({
      tipo: 'sim_nao',
      abreChamado: true,
      respostaProblema: 'sim',
      categoriaChamado: 'Motor',
    });
    expect(() => modeloChecklistSchema.parse({ ...MODELO, perguntas: [{ id: 1 }] })).toThrow();
    expect(versaoChecklistSchema.parse(VERSOES[0])).toMatchObject({
      resumo: ['Foto desligada: Traseira'],
    });
    expect(
      listaTanquesVeiculosSchema.parse({ itens: [TANQUE_VEICULO], total: 1 }).itens[0],
    ).toEqual({
      veiculoId: TANQUE_VEICULO.veiculo_id,
      placa: 'TST1A23',
      marca: 'Fiat',
      modelo: 'Strada',
      capacidadeVeiculoL: null,
      capacidadeModeloL: 58,
      capacidadeEfetivaL: 58,
    });
    expect(subunidadeSchema.parse(SUBUNIDADES[0])).toMatchObject({ codigo: 'cc_srv', ativo: true });
    expect(() => regraSchema.parse({ ...REGRA_GERAL, escopo: 'planeta' })).toThrow();
  });

  it('tipos de subunidade da tela têm rótulo', () => {
    expect(TIPOS_SUBUNIDADE_TELA.map((t) => TIPO_SUBUNIDADE_ROTULOS[t].plural)).toEqual([
      'Centros de custo',
      'Regionais',
      'Outros',
    ]);
  });
});
