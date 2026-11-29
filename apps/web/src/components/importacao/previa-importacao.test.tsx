import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { resultadoPessoas, resultadoSemValidas } from '@/lib/importacao-api/__fixtures__/respostas';
import { PreviaImportacao } from './previa-importacao';

const botaoAplicar = (html: string) => /<button[^>]*>Aplicar [^<]*<\/button>/.exec(html)?.[0] ?? '';

describe('PreviaImportacao', () => {
  it('contadores, erros por linha, avisos e amostra pseudonimizada', () => {
    const html = renderToStaticMarkup(
      <PreviaImportacao resultado={resultadoPessoas} avisosAbertos />,
    );
    for (const t of ['Linhas lidas', 'Válidas', 'Com erro', 'Avisos']) expect(html).toContain(t);
    expect(html).toContain('aria-label="Linhas com erro"');
    expect(html).toContain('SITUAÇÃO inválida');
    expect(html).toContain('1 aviso');
    expect(html).toContain('unidade inexistente: AMAZ08; linha ignorada');
    expect(html).toContain('pseudonimizado');
    expect(html).toContain('Pessoa Fictícia 0001');
    expect(html).toContain('*******1234 (AB)');
    expect(html).toContain('+999 66 *****-1234');
    expect(html).toContain('tabular-nums');
    expect(botaoAplicar(html)).toContain('Aplicar 1 linha válida');
    expect(botaoAplicar(html)).not.toContain('disabled=""');
  });

  it('avisos ficam recolhidos por padrão (Collapsible)', () => {
    const html = renderToStaticMarkup(<PreviaImportacao resultado={resultadoPessoas} />);
    expect(html).toContain('data-state="closed"');
    expect(html).not.toContain('AMAZ08');
  });

  it('sem linha válida: Aplicar desabilitado e explicação', () => {
    const html = renderToStaticMarkup(<PreviaImportacao resultado={resultadoSemValidas} />);
    expect(botaoAplicar(html)).toContain('disabled=""');
    expect(html).toContain('não há linha válida para gravar');
    expect(html).toContain('Nenhuma linha válida para gravar.');
    expect(html).not.toContain('aviso');
  });

  it('aplicada: mostra o resultado, junta os avisos da aplicação e some o Aplicar', () => {
    const html = renderToStaticMarkup(
      <PreviaImportacao
        avisosAbertos
        resultado={{
          ...resultadoPessoas,
          erros: [],
          aplicada: true,
          aplicacao: { criados: 1, atualizados: 0, avisos: ['3 pessoas não vieram na base'] },
        }}
      />,
    );
    expect(html).toContain('Importação gravada: 1 criados e 0 atualizados.');
    expect(html).toContain('2 avisos');
    expect(html).toContain('3 pessoas não vieram na base');
    expect(html).toContain('Nenhuma linha com erro.');
    expect(botaoAplicar(html)).toBe('');
  });
});
