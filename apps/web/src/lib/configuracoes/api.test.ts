import { describe, expect, it } from 'vitest';
import { MODELO, REGRA_GERAL, SUBUNIDADES, TANQUES } from './__fixtures__/respostas';
import {
  TIPOS_SUBUNIDADE_TELA,
  TIPO_SUBUNIDADE_ROTULOS,
  modeloChecklistSchema,
  regraSchema,
  subunidadeSchema,
  tanqueSchema,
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
  });

  it('tanque, modelo de checklist e subunidade', () => {
    expect(tanqueSchema.parse(TANQUES[0])).toMatchObject({ modelo: 'Hilux', capacidadeL: 80 });
    const m = modeloChecklistSchema.parse(MODELO);
    expect(m.perguntas[0]).toMatchObject({ problemaQuando: 'sim', categoriaChamado: 'mecanica' });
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
