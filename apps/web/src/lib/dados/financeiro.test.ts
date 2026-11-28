import { describe, expect, it } from 'vitest';
import {
  listarImportacoes,
  obterConciliacao,
  obterFechamento,
  obterPreviaImportacao,
} from './financeiro';

describe('financeiro (mock)', () => {
  it('fechamento: contadores batem com os documentos de exemplo', async () => {
    const f = await obterFechamento();
    expect(f.contadores.xml).toBe(41);
    expect(f.documentos.some((d) => d.metodo === 'ia')).toBe(true);
    expect(f.pacote.arquivos.length).toBeGreaterThan(0);
  });

  it('conciliação usa a regra do domínio', async () => {
    const c = await obterConciliacao();
    const raa = c.linhas.find((l) => l.placa === 'RAA8B13')!;
    expect(raa.resultado.status).toBe('divergente');
    const qct = c.linhas.find((l) => l.placa === 'QCT7H44')!;
    expect(qct.resultado.status).toBe('ok');
    expect(c.totalSemOs).toBe(
      c.linhas.reduce((s, l) => s + Math.max(0, l.kmRastreador - l.kmOs), 0),
    );
  });

  it('importações e prévia com erros por linha', async () => {
    expect((await listarImportacoes()).map((i) => i.origem)).toContain('mobi7');
    const previa = await obterPreviaImportacao();
    expect(previa.filter((l) => l.erro)).toHaveLength(3);
  });
});
