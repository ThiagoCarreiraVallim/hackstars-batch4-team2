import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { importacao } from '@/lib/importacao-api/__fixtures__/respostas';
import { HistoricoImportacoes } from './historico-importacoes';

describe('HistoricoImportacoes', () => {
  it('vazio: "Nenhuma importação ainda."', () => {
    const html = renderToStaticMarkup(<HistoricoImportacoes itens={[]} />);
    expect(html).toContain('Nenhuma importação ainda.');
    expect(html).not.toContain('<table');
  });

  it('lista fonte, arquivo, quem, contagens e situação', () => {
    const html = renderToStaticMarkup(
      <HistoricoImportacoes
        itens={[importacao, { ...importacao, id: 'x', fonte: 'prime', situacao: 'falhou' }]}
      />,
    );
    expect(html).toContain('Base de pessoas');
    expect(html).toContain('Prime');
    expect(html).toContain('base-ficticia.xlsx');
    expect(html).toContain('ana.teste');
    expect(html).toContain('Validada');
    expect(html).toContain('Falhou');
    expect(html).toContain('tabular-nums');
  });
});
