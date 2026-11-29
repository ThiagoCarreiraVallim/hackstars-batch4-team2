import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { importacao } from '@/lib/importacao-api/__fixtures__/respostas';
import { CartoesFontes } from './cartoes-fontes';

const vazio = {
  prime: null,
  planilha_orcamento: null,
  planilha_frota: null,
  planilha_pessoas: null,
  planilha_unidades: null,
};

describe('CartoesFontes', () => {
  it('vazio: cada fonte diz "Nenhuma importação ainda."; Prime só leitura; aviso da frota', () => {
    const html = renderToStaticMarkup(<CartoesFontes ultimas={vazio} />);
    for (const t of [
      'Prime',
      'Custo operacional',
      'Relação de veículos',
      'Base de pessoas',
      'Mapa de unidades',
    ])
      expect(html).toContain(t);
    expect(html.match(/Nenhuma importação ainda\./g)).toHaveLength(5);
    expect(html).toContain('Só leitura');
    expect(html).toContain('importar:prime');
    expect(html).toContain('Este banco já tem a frota carregada do Prime');
  });

  it('última importação: situação em Badge, data e quem enviou', () => {
    const html = renderToStaticMarkup(
      <CartoesFontes
        ultimas={{
          ...vazio,
          prime: { ...importacao, fonte: 'prime', situacao: 'importada' },
          planilha_pessoas: importacao,
        }}
      />,
    );
    expect(html).toContain('Importada');
    expect(html).toContain('Validada');
    expect(html).toContain('10/03 11:30 · por ana.teste');
    expect(html.match(/Nenhuma importação ainda\./g)).toHaveLength(3);
  });
});
