import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SelectField, TextAreaField, TextField } from './field';

describe('campos de formulário', () => {
  it('TextField liga label ao input e descreve a ajuda', () => {
    const html = renderToStaticMarkup(<TextField id="km" rotulo="Km atual" ajuda="Do painel" />);
    expect(html).toContain('<label for="km"');
    expect(html).toContain('id="km"');
    expect(html).toContain('aria-describedby="km-ajuda"');
    expect(html).toContain('min-h-11');
  });

  it('erro substitui a ajuda e marca aria-invalid', () => {
    const html = renderToStaticMarkup(
      <TextField id="km" rotulo="Km" ajuda="x" erro="Informe o km" />,
    );
    expect(html).toContain('aria-invalid="true"');
    expect(html).toContain('aria-describedby="km-erro"');
    expect(html).toContain('Informe o km');
    expect(html).not.toContain('km-ajuda');
  });

  it('SelectField renderiza opções', () => {
    const html = renderToStaticMarkup(
      <SelectField id="p" rotulo="Prioridade" opcoes={[{ valor: 'alta', rotulo: 'Alta' }]} />,
    );
    expect(html).toContain('<option value="alta">Alta</option>');
  });

  it('TextAreaField renderiza textarea com label', () => {
    const html = renderToStaticMarkup(<TextAreaField id="d" rotulo="Descrição" />);
    expect(html).toContain('<textarea');
    expect(html).toContain('Descrição');
    expect(html).not.toContain('aria-describedby');
  });
});
