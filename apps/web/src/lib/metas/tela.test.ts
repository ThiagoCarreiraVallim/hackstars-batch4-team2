import { describe, expect, it } from 'vitest';
import { F_ALFA, fetchFalso } from './__fixtures__/respostas';
import { IndicadoresApi, obterOpcoes } from './api';
import { carregarTelaMetas, carregarTelaNota, mesesDoPeriodo, selectsDoFiltro } from './tela';

const AGORA = new Date('2026-11-28T15:00:00Z');
const api = (falhar?: string) => {
  const f = fetchFalso(falhar);
  return {
    api: new IndicadoresApi('http://api', async () => undefined, f.http),
    chamadas: f.chamadas,
  };
};

describe('telas de metas e Nota da Frota', () => {
  it('metas: período, opções, resultado e uma filial ou várias', async () => {
    const { api: a, chamadas } = api();
    const t = await carregarTelaMetas(a, { periodo: '3m' }, AGORA);
    if (!t.ok) throw new Error(t.erro);
    expect(t.periodo).toEqual({ de: '2026-09', ate: '2026-11' });
    expect(t.meses).toEqual(['2026-09', '2026-10', '2026-11']);
    expect(t.rotuloPeriodo).toBe('set/26 a nov/26');
    expect(t.umaFilial).toBe(false);
    expect(t.metas).toHaveLength(2);
    expect(chamadas).toContain('/metas/resultado?de=2026-09&ate=2026-11');
    const uma = await carregarTelaMetas(a, { filial: F_ALFA }, AGORA);
    expect(uma.ok && uma.umaFilial).toBe(true);
  });

  it('erro da API vira estado de erro', async () => {
    const t = await carregarTelaMetas(api('/metas/resultado').api, {}, AGORA);
    expect(t).toEqual({ ok: false, erro: 'Seu perfil não vê a visão da diretoria.' });
    const n = await carregarTelaNota(api('/painel/nota-frota').api, {}, AGORA, 'mes');
    expect(n.ok).toBe(false);
  });

  it('nota: ranking sem o filtro de filial e o gráfico por empresa ou mês', async () => {
    const { api: a, chamadas } = api();
    const t = await carregarTelaNota(a, { filial: F_ALFA }, AGORA, 'mes');
    if (!t.ok) throw new Error(t.erro);
    expect(t.ranking.itens).toHaveLength(2);
    expect(chamadas.filter((c) => c.startsWith('/painel/nota-frota'))).toEqual([
      '/painel/nota-frota?de=2026-11&ate=2026-11&agrupar=filial',
      `/painel/nota-frota?de=2026-11&ate=2026-11&filial_id=${F_ALFA}&agrupar=mes`,
    ]);
  });

  it('selects da FiltroBar: filial da empresa escolhida, departamento opcional', async () => {
    const opcoes = await obterOpcoes(api().api);
    const s = selectsDoFiltro(opcoes, { periodo: 'mes', cidade: 'Alfa' });
    expect(s.map((x) => x.chave)).toEqual(['empresa', 'cidade', 'filial', 'departamento']);
    expect(s[2]!.opcoes).toEqual([{ valor: F_ALFA, rotulo: 'Alfa' }]);
    expect(selectsDoFiltro(opcoes, { periodo: 'mes' }, { comDepartamento: false })).toHaveLength(3);
    expect(mesesDoPeriodo({ de: '2025-12', ate: '2026-01' })).toEqual(['2025-12', '2026-01']);
  });
});
