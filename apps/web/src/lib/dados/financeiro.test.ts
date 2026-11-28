import { describe, expect, it } from 'vitest';
import {
  barrasConciliacao,
  filtrarConciliacao,
  hashCurto,
  obterConciliacao,
  obterFechamento,
  obterFechamentoFilial,
  sha256,
  tomDesvio,
  verificarArquivoDemo,
} from './financeiro';

describe('financeiro (mock)', () => {
  it('fechamento: filiais com XML × PDF, situação e resumo das 20 filiais', async () => {
    const f = await obterFechamento();
    expect(f.contadores).toEqual({ xml: 41, pdf: 23 });
    expect(f.filiais).toHaveLength(12);
    const r = f.resumoFiliais;
    expect(r.pronto + r.divergencia + r.falta_nf).toBe(f.totalFiliais);
    expect(f.etapas.filter((e) => e.estado === 'atual')).toHaveLength(1);
  });

  it('detalhe da filial: documentos, rateio por centro de custo e hashes sha256', async () => {
    const sorriso = (await obterFechamentoFilial('Sorriso'))!;
    expect(sorriso.situacao).toBe('divergencia');
    expect(sorriso.documentos.map((d) => d.metodo)).toEqual(['xml', 'api', 'xml', 'pdf']);
    expect(sorriso.rateio.linhas).toHaveLength(2);
    expect(sorriso.rateio.linhas.reduce((s, l) => s + l.valor, 0)).toBeCloseTo(1312.4, 2);
    expect(sorriso.rateio.linhas[0]!.centroCusto).toMatch(/ · Sorriso$/);
    for (const a of sorriso.pacote.arquivos) expect(a.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(new Set(sorriso.pacote.arquivos.map((a) => a.sha256)).size).toBe(
      sorriso.pacote.arquivos.length,
    );
    expect((await obterFechamentoFilial('Sinop'))!.documentos).toHaveLength(3);
    expect((await obterFechamentoFilial('Alta Floresta'))!.documentos[0]!.conferencia.tom).toBe(
      'critico',
    );
    expect(await obterFechamentoFilial('Marte')).toBeNull();
  });

  it('verificação: original confere, alterado não; hash curto para a tela', async () => {
    const [a] = (await obterFechamentoFilial('Sinop'))!.pacote.arquivos;
    expect(verificarArquivoDemo(a!, false)).toBe(true);
    expect(verificarArquivoDemo(a!, true)).toBe(false);
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(hashCurto('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')).toBe(
      'ba78…15ad',
    );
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
