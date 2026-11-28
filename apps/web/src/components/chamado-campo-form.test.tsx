import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CATEGORIAS_CAMPO, textoPrioridade } from '@/lib/dados';
import { ChamadoCampoForm } from './chamado-campo-form';

const categorias = CATEGORIAS_CAMPO.map((c) => ({
  id: c.id,
  rotulo: c.rotulo,
  prioridade: textoPrioridade(c),
}));

describe('ChamadoCampoForm', () => {
  const html = renderToStaticMarkup(
    <ChamadoCampoForm
      acao={async (e) => e}
      categorias={categorias}
      veiculo={{ placa: 'QBX4F21', placaTexto: 'QBX-4F21', filial: 'Sinop' }}
    />,
  );

  it('mostra a grade de 6 categorias com a primeira marcada e a linha de prioridade', () => {
    expect(html.match(/aria-pressed="(true|false)"/g)).toHaveLength(6);
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('Pane / não liga');
    expect(html).toContain('Prioridade alta: a gestão de frota responde em até 30 min.');
    expect(html).toContain('name="categoria" value="pneu"');
  });

  it('começa buscando o GPS e sem botão de áudio (só aparece se o navegador grava)', () => {
    expect(html).toContain('GPS: buscando o local...');
    expect(html).toContain('name="gps" value="indisponivel"');
    expect(html).not.toContain('Gravar áudio');
    expect(html).toContain('Anexar foto');
    expect(html).toContain('QBX-4F21 · Sinop');
    expect(html).toContain('Enviar chamado');
  });
});
