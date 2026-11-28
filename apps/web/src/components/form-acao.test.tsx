import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FormAcao } from './form-acao';

describe('FormAcao', () => {
  it('renderiza os campos e o botão, sem mensagem no estado inicial', () => {
    const html = renderToStaticMarkup(
      <FormAcao acao={async (e) => e} botao="Cadastrar OS" rotulos={{ placa: 'Placa' }}>
        <input name="placa" />
      </FormAcao>,
    );
    expect(html).toContain('name="placa"');
    expect(html).toContain('Cadastrar OS');
    expect(html).toContain('type="submit"');
    expect(html).not.toContain('role="alert"');
  });
});
