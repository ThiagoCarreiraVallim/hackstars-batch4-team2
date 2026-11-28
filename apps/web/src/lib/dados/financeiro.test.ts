import { describe, expect, it } from 'vitest';
import {
  barrasConciliacao,
  filtrarConciliacao,
  obterConciliacao,
  obterFechamento,
  tomDesvio,
} from './financeiro';

describe('financeiro (mock)', () => {
  it('fechamento: contadores batem com os documentos de exemplo', async () => {
    const f = await obterFechamento();
    expect(f.contadores.xml).toBe(41);
    expect(f.documentos.some((d) => d.metodo === 'ia')).toBe(true);
    expect(f.pacote.arquivos.length).toBeGreaterThan(0);
  });

  it('conciliação usa a regra do domínio e ordena pelo maior desvio', async () => {
    const c = await obterConciliacao();
    expect(c.linhas[0]!.placa).toBe('QCT7H44');
    const raa = c.linhas.find((l) => l.placa === 'RAA8B13')!;
    expect(raa.resultado.status).toBe('divergente');
    expect(raa.maiorDesvioPct).toBe(21.9);
    const qah = c.linhas.find((l) => l.placa === 'QAH9D02')!;
    expect(qah.resultado.status).toBe('ok');
    const pecas = c.linhas.find((l) => l.placa === 'RAC2J09')!;
    expect(pecas.kmOs).toBeNull();
    expect(c.totalSemOs).toBe(
      c.linhas.reduce(
        (s, l) => s + (l.kmOs === null ? 0 : Math.max(0, l.kmRastreador - l.kmOs)),
        0,
      ),
    );
    expect(c.resumo.veiculosComDesvio).toBe(
      c.linhas.filter((l) => l.resultado.status === 'divergente').length,
    );
  });

  it('filtro de desvios, tom do selo e barras do painel lateral', async () => {
    const { linhas } = await obterConciliacao();
    const so = filtrarConciliacao(linhas, true);
    expect(so.every((l) => l.maiorDesvioPct > 10)).toBe(true);
    expect(so.length).toBeLessThan(linhas.length);
    expect(filtrarConciliacao(linhas, false)).toHaveLength(linhas.length);
    expect([tomDesvio(21.9), tomDesvio(12.7), tomDesvio(2)]).toEqual([
      'critico',
      'atencao',
      'sucesso',
    ]);
    const barras = barrasConciliacao(linhas.find((l) => l.placa === 'RAC2J09')!);
    expect(barras.map((b) => b.largura)).toEqual([95, 83, 0]);
    expect(barras[2]!.km).toBeNull();
  });
});
