import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { REGRA_ID, regra } from '@/lib/configuracoes/__fixtures__/respostas';
import { RegrasForm } from './regras-form';

describe('RegrasForm', () => {
  it('campos preenchidos com a regra, rodapé da versão e botão', () => {
    const html = renderToStaticMarkup(<RegrasForm regra={regra()} acao={vi.fn()} />);
    expect(html).toContain(`value="${REGRA_ID}"`);
    expect(html).toContain('Abre às');
    expect(html).toContain('Fecha às');
    expect(html).toContain('type="time"');
    expect(html).toContain('value="05:00"');
    expect(html).toContain('Intervalo mínimo (min)');
    expect(html).toContain('Máximo por dia');
    expect(html).toContain('Gasolina · mínimo');
    expect(html).toContain('Etanol · mínimo');
    expect(html).toContain('Diesel · mínimo');
    expect(html).toContain('value="12"');
    expect(html).toContain('Versão 4 · alterada por Gestora Teste em 28/11/2026 10:01');
    expect(html).toContain('Salvar regras');
  });

  it('faixa ausente fica vazia', () => {
    const r = { ...regra(), faixasKmL: {} };
    const html = renderToStaticMarkup(<RegrasForm regra={r} acao={vi.fn()} />);
    expect(html).toContain('name="diesel_min"');
    expect(html).not.toContain('value="13"');
  });
});
