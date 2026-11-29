import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { regraFilial } from '@/lib/configuracoes/__fixtures__/respostas';
import { RegrasEspecificas, faixasTexto } from './regras-especificas';

describe('RegrasEspecificas', () => {
  it('tabela só leitura com escopo, janela e faixas', () => {
    const html = renderToStaticMarkup(
      <RegrasEspecificas regras={[regraFilial()]} nomeAlvo={() => 'Filial Teste'} />,
    );
    expect(html).toContain('Vale para');
    expect(html).toContain('Filial');
    expect(html).toContain('Filial Teste');
    expect(html).toContain('05:00–21:00');
    expect(html).toContain('Diesel 4–10');
  });

  it('vazio e faixas ausentes', () => {
    expect(renderToStaticMarkup(<RegrasEspecificas regras={[]} />)).toContain(
      'Nenhuma filial ou veículo com regra própria.',
    );
    expect(faixasTexto({ faixasKmL: {} })).toBe('—');
  });
});
