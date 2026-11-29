import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  AjustarIntervalo,
  BotaoLiberarCrlv,
  EditarCondutores,
  EnviarCrlv,
  FormCondutores,
  FormCrlv,
  FormIntervalo,
  FormRecusarChecklist,
  RecusarChecklist,
} from './acoes-ficha';

const acao = vi.fn();
const PESSOAS = [
  { id: 'p1', nome: 'Pessoa Simulada A' },
  { id: 'p2', nome: 'Pessoa Simulada B' },
];

describe('ações da ficha', () => {
  it('editar condutores: pessoas, marcados como hidden e principal', () => {
    const html = renderToStaticMarkup(
      <FormCondutores acao={acao} pessoas={PESSOAS} selecionados={['p2']} principal={null} />,
    );
    expect(html).toContain('Pessoa Simulada A');
    expect(html).toContain('name="condutor_ids" value="p2"');
    // sem principal escolhido, o primeiro marcado vira principal
    expect(html).toContain('name="principal_id" value="p2"');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('O checklist é do veículo');
    expect(html).toContain('Salvar');
    const vazio = renderToStaticMarkup(
      <FormCondutores acao={acao} pessoas={[]} selecionados={[]} principal={null} />,
    );
    expect(vazio).toContain('Nenhuma pessoa ativa encontrada.');
    expect(vazio).not.toContain('principal_id');
  });

  it('CRLV: arquivo, validade e exercício; liberar ou revogar', () => {
    const html = renderToStaticMarkup(<FormCrlv acao={acao} vencimento="2026-12-31" />);
    expect(html).toContain('name="arquivo"');
    expect(html).toContain('accept="application/pdf,image/jpeg,image/png"');
    expect(html).toContain('value="2026-12-31"');
    expect(html).toContain('name="exercicio"');
    expect(renderToStaticMarkup(<BotaoLiberarCrlv acao={acao} liberado={false} />)).toContain(
      'Liberar para o condutor',
    );
    expect(renderToStaticMarkup(<BotaoLiberarCrlv acao={acao} liberado />)).toContain('Revogar');
  });

  it('recusar checklist: motivo obrigatório, confirmação e botão destrutivo', () => {
    const html = renderToStaticMarkup(
      <FormRecusarChecklist acao={acao} resumo="Checklist de 28/11 · RQP3E45" />,
    );
    expect(html).toContain('Checklist de 28/11 · RQP3E45');
    expect(html).toMatch(/<textarea[^>]*name="motivo"[^>]*required/);
    expect(html).toContain('minLength="5"');
    expect(html).toMatch(/type="checkbox" required="" class="size-5" name="confirmar" value="sim"/);
    expect(html).toContain('o condutor terá de fazer outro');
    expect(html).toContain('Recusar e pedir novo');
  });

  it('intervalo com o valor atual', () => {
    const html = renderToStaticMarkup(<FormIntervalo acao={acao} intervaloKm={10000} />);
    expect(html).toContain('name="intervalo_km"');
    expect(html).toContain('value="10000"');
    expect(html).toContain('Padrão: 10.000 km');
  });

  it('diálogos fechados mostram só o botão', () => {
    expect(
      renderToStaticMarkup(<RecusarChecklist acao={acao} resumo="Checklist de 28/11" />),
    ).toContain('Recusar e pedir novo');
    expect(
      renderToStaticMarkup(
        <EditarCondutores acao={acao} pessoas={PESSOAS} selecionados={[]} principal={null} />,
      ),
    ).toContain('Editar condutores');
    expect(renderToStaticMarkup(<EnviarCrlv acao={acao} vencimento={null} />)).toContain(
      'Enviar CRLV',
    );
    expect(
      renderToStaticMarkup(<AjustarIntervalo acao={acao} intervaloKm={10000} modelo="Fiat Uno" />),
    ).toContain('Ajustar intervalo deste modelo');
  });
});
