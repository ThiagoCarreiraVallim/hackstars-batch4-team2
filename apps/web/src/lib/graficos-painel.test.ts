import { describe, expect, it } from 'vitest';
import { obterOrcadoRealizado } from './dados';
import { CONFIG_CUSTO, composicaoCusto, custoPorArea } from './graficos-painel';

describe('gráficos do painel', () => {
  it('custo por área soma combustível e locação e ordena do maior ao menor', async () => {
    const orcado = await obterOrcadoRealizado('mes');
    const linhas = custoPorArea(orcado);
    expect(linhas).toHaveLength(orcado.linhas.length);
    expect(linhas[0]).toMatchObject({ area: 'Serviços', combustivel: 33_870, locacao: 61_240 });
    const totais = linhas.map((l) => Number(l.combustivel) + Number(l.locacao));
    expect([...totais].sort((a, b) => b - a)).toEqual(totais);
  });

  it('composição usa as chaves do config e fecha com o total', async () => {
    const orcado = await obterOrcadoRealizado('ano');
    const fatias = composicaoCusto(orcado);
    expect(fatias.map((f) => f.categoria)).toEqual(Object.keys(CONFIG_CUSTO));
    expect(fatias.reduce((s, f) => s + Number(f.valor), 0)).toBe(orcado.total.geral.realizado);
  });
});
