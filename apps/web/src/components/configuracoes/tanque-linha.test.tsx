import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { tanqueVeiculo as tanque } from '@/lib/configuracoes/__fixtures__/respostas';
import { TanqueLinha } from './tanque-linha';

describe('TanqueLinha', () => {
  it('placa formatada, capacidade do modelo e campo vazio = usa a do modelo', () => {
    const html = renderToStaticMarkup(
      <table>
        <tbody>
          <TanqueLinha tanque={tanque()} acao={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(html).toContain('TST-1A23');
    expect(html).toContain('Fiat Strada');
    expect(html).toContain('>58<');
    expect(html).toContain('placeholder="usa a do modelo"');
    expect(html).toContain('aria-label="Tanque de TST-1A23 (L)"');
    expect(html).toContain('Salvar');
  });

  it('capacidade própria preenchida; modelo sem capacidade mostra —', () => {
    const t = { ...tanque(), capacidadeVeiculoL: 60.5, capacidadeModeloL: null };
    const html = renderToStaticMarkup(
      <table>
        <tbody>
          <TanqueLinha tanque={t} acao={vi.fn()} />
        </tbody>
      </table>,
    );
    expect(html).toContain('value="60,5"');
    expect(html).toContain('—');
  });
});
