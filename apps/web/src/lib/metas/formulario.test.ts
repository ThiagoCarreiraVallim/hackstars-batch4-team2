import { describe, expect, it } from 'vitest';
import { D_SERV, F_ALFA } from './__fixtures__/respostas';
import { PADRAO, lerFormularioMetas, lerNumero } from './formulario';

function form(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

const padrao = {
  [`${PADRAO}.combustivel`]: '300',
  [`${PADRAO}.manutencao`]: '1.500,00',
  [`${PADRAO}.custo_km`]: '1,20',
  [`${PADRAO}.checklist`]: '90',
};

describe('formulário Editar metas', () => {
  it('lê número em pt-BR', () => {
    expect(lerNumero('1.500,50')).toBe(1500.5);
    expect(lerNumero('1.2')).toBe(1.2);
    expect(lerNumero('')).toBeUndefined();
    expect(lerNumero('abc')).toBeNaN();
  });

  it('padrão de todas as filiais; departamento em branco herda o padrão', () => {
    const r = lerFormularioMetas(
      form({ filial: 'todas', vale_a_partir: '2026-12', linhas: `${D_SERV},${PADRAO}`, ...padrao }),
    );
    expect(r).toEqual({
      ok: true,
      metas: [
        {
          filial_id: null,
          departamento_id: null,
          competencia_inicio: '2026-12',
          combustivel_litros_mes: 300,
          manutencao_reais_mes: 1500,
          custo_km_reais: 1.2,
          checklist_em_dia_pct: 90,
        },
      ],
    });
  });

  it('meta da filial para um departamento', () => {
    const r = lerFormularioMetas(
      form({
        filial: F_ALFA,
        vale_a_partir: '2026-12',
        linhas: `${D_SERV},${PADRAO},lixo`,
        ...padrao,
        [`${D_SERV}.combustivel`]: '900',
        [`${D_SERV}.manutencao`]: '0',
        [`${D_SERV}.custo_km`]: '1,1',
        [`${D_SERV}.checklist`]: '85',
      }),
    );
    if (!r.ok) throw new Error('esperava ok');
    expect(r.metas.map((m) => [m.filial_id, m.departamento_id, m.manutencao_reais_mes])).toEqual([
      [F_ALFA, D_SERV, 0],
      [F_ALFA, null, 1500],
    ]);
  });

  it('erros com mensagem em pt-BR por campo', () => {
    const r = lerFormularioMetas(
      form({
        filial: 'x',
        vale_a_partir: '12/2026',
        linhas: `${D_SERV},${PADRAO}`,
        [`${D_SERV}.combustivel`]: '0',
        [`${D_SERV}.custo_km`]: '1',
        [`${D_SERV}.checklist`]: '101',
      }),
    );
    if (r.ok) throw new Error('esperava erro');
    expect(r.erros).toMatchObject({
      filial: 'Filial inválida.',
      vale_a_partir: 'Informe o mês (AAAA-MM).',
      [`${D_SERV}.combustivel`]: 'Informe um número maior que zero.',
      [`${D_SERV}.manutencao`]: 'Preencha este campo.',
      [`${D_SERV}.checklist`]: 'Informe um inteiro de 0 a 100.',
      [`${PADRAO}.combustivel`]: 'Preencha este campo.',
    });
  });
});
