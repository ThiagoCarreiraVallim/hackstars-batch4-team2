import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { REPORT } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoReport, baixarCsv } from './report';

describe('ArtefatoReport', () => {
  it('tabela com números à direita, linha de totais, corte e CSV', () => {
    const html = renderToStaticMarkup(
      <ArtefatoReport artefato={REPORT} recorte={{ periodo: 'out/2026' }} destino="/painel" />,
    );
    expect(html).toContain('scope="col"');
    expect(html).toContain('RQX1A23');
    expect(html).toContain('R$ 300,50');
    expect(html).toContain('data-slot="table-footer"');
    expect(html).toContain('Total');
    expect(html).toContain('R$ 540,50');
    expect(html).toContain('Mostrando 2 de 10 linhas.');
    expect(html).toContain('Baixar CSV');
    expect(html).toContain('text-right tabular-nums');
  });

  it('sem linhas: aviso e sem CSV', () => {
    const html = renderToStaticMarkup(
      <ArtefatoReport
        artefato={{ ...REPORT, rows: [], totals: undefined, total: undefined }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(html).toContain('Nenhuma linha no período.');
    expect(html).not.toContain('Baixar CSV');
  });
});

describe('baixarCsv', () => {
  it('cria o link de download com o nome do relatório', () => {
    const click = vi.fn();
    const link = { href: '', download: '', click };
    const doc = { createElement: vi.fn().mockReturnValue(link) } as unknown as Document;
    const criar = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
    const revogar = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    vi.useFakeTimers();
    baixarCsv(REPORT, doc);
    vi.runAllTimers();
    vi.useRealTimers();
    expect(link).toMatchObject({ href: 'blob:x', download: 'abastecimentos-do-mes.csv' });
    expect(click).toHaveBeenCalled();
    expect(criar.mock.calls[0]![0]).toBeInstanceOf(Blob);
    expect(revogar).toHaveBeenCalledWith('blob:x');
    criar.mockRestore();
    revogar.mockRestore();
  });
});
