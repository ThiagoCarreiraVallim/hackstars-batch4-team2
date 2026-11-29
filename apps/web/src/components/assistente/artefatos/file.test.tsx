import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FILE } from '@/lib/assistente/__fixtures__/chat';
import { ArtefatoFile, urlSegura } from './file';

const antes = new Date('2026-11-29T12:00:00Z');

describe('ArtefatoFile', () => {
  it('cartão de download com tipo, tamanho e validade', () => {
    const html = renderToStaticMarkup(
      <ArtefatoFile artefato={FILE} recorte={{ periodo: null }} destino={null} agora={antes} />,
    );
    expect(html).toContain('abastecimentos-2026-10.xlsx');
    expect(html).toContain('Planilha Excel · 2 KB · Vale até 30/11 14:00');
    expect(html).toContain('href="https://arquivos.exemplo/relatorio.xlsx"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('Baixar');
  });

  it('link vencido ou com protocolo perigoso não vira botão', () => {
    const vencido = renderToStaticMarkup(
      <ArtefatoFile
        artefato={FILE}
        recorte={{ periodo: null }}
        destino={null}
        agora={new Date('2026-12-01T00:00:00Z')}
      />,
    );
    expect(vencido).toContain('Link vencido');
    expect(vencido).not.toContain('href=');
    const perigoso = renderToStaticMarkup(
      <ArtefatoFile
        artefato={{
          ...FILE,
          url: 'javascript:alert(1)',
          expires: undefined,
          size: undefined,
          mimetype: 'text/plain',
        }}
        recorte={{ periodo: null }}
        destino={null}
      />,
    );
    expect(perigoso).not.toContain('javascript:');
    expect(perigoso).toContain('text/plain');
  });
});

describe('urlSegura', () => {
  it('só http e https', () => {
    expect(urlSegura('https://a.b/c')).toBe('https://a.b/c');
    expect(urlSegura('http://a.b/')).toBe('http://a.b/');
    expect(urlSegura('javascript:alert(1)')).toBeNull();
    expect(urlSegura('não é url')).toBeNull();
  });
});
