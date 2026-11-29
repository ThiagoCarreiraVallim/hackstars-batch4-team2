import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { configTeste } from '@/lib/visao-personalizada/__fixtures__/dados';
import { MontarVisao, type MontarVisaoProps } from './montar-visao';

const base: MontarVisaoProps = {
  config: configTeste(),
  onChange: vi.fn(),
  visoes: [],
  salvando: false,
  onSalvar: vi.fn(),
  onCarregar: vi.fn(),
  onApagar: vi.fn(),
};

describe('MontarVisao', () => {
  it('seletores de indicador, gráfico, linhas e colunas e o campo de salvar', () => {
    const html = renderToStaticMarkup(<MontarVisao {...base} />);
    expect(html).toContain('Montar a visão');
    for (const id of ['visao-indicador', 'visao-grafico', 'visao-linhas', 'visao-colunas']) {
      expect(html).toContain(`for="${id}"`);
    }
    expect(html).toContain('placeholder="Ex.: Diesel por cidade"');
    expect(html).toContain('maxLength="60"');
    expect(html).toContain('>Salvar<');
    expect(html).toContain('Nenhuma visão salva ainda.');
  });

  it('chips das visões salvas com botão de apagar', () => {
    const html = renderToStaticMarkup(
      <MontarVisao
        {...base}
        config={configTeste({ colunas: null })}
        salvando
        visoes={[{ id: 'v1', nome: 'Diesel por cidade', config: configTeste(), atualizadoEm: '' }]}
      />,
    );
    expect(html).toContain('>Diesel por cidade<');
    expect(html).toContain('aria-label="Apagar a visão Diesel por cidade"');
    expect(html).toContain('Salvando…');
  });

  it('sem conseguir ler as visões salvas, avisa', () => {
    const html = renderToStaticMarkup(<MontarVisao {...base} visoes={null} />);
    expect(html).toContain('Não foi possível carregar as visões salvas.');
  });
});
