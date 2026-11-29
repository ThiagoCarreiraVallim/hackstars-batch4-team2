import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { SetoresCheckbox, alternarSetor } from './setores-checkbox';

const opcoes = [
  { id: 'd1', nome: 'Serviços' },
  { id: 'd2', nome: 'Peças' },
];

describe('SetoresCheckbox', () => {
  it('marca os selecionados e manda só eles no form', () => {
    const html = renderToStaticMarkup(
      <SetoresCheckbox
        opcoes={opcoes}
        selecionados={['d2']}
        onChange={() => {}}
        name="departamentos"
        legenda="Setores que este gestor acompanha"
        ajuda="Dica"
        erro="Escolha pelo menos um setor."
      />,
    );
    expect(html).toContain('Setores que este gestor acompanha');
    expect(html).toContain('Serviços');
    expect(html).toMatch(/data-state="checked"/);
    expect(html).toContain('<input type="hidden" name="departamentos" value="d2"/>');
    expect(html).not.toContain('value="d1"');
    expect(html).toContain('Escolha pelo menos um setor.');
    expect(html).toContain('min-h-11');
  });

  it('sem opções avisa; compacto sem borda', () => {
    expect(
      renderToStaticMarkup(<SetoresCheckbox opcoes={[]} selecionados={[]} onChange={() => {}} />),
    ).toContain('Nenhum departamento ativo.');
    const html = renderToStaticMarkup(
      <SetoresCheckbox compacto opcoes={opcoes} selecionados={[]} onChange={() => {}} />,
    );
    expect(html).not.toContain('rounded-lg border');
    expect(html).not.toContain('type="hidden"');
  });

  it('alternarSetor adiciona e tira sem repetir', () => {
    expect(alternarSetor(['d1'], 'd2', true)).toEqual(['d1', 'd2']);
    expect(alternarSetor(['d1', 'd2'], 'd1', false)).toEqual(['d2']);
    expect(alternarSetor(['d1'], 'd1', true)).toEqual(['d1']);
  });
});
