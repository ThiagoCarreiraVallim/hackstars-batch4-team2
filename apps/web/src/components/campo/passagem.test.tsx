import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/campo/acoes-passagem', () => ({ acaoPassagem: vi.fn() }));

import type { DadosPassagem } from '@/lib/campo/passagem';
import { TelaPassagem } from './passagem';

const dados = (posse: DadosPassagem['posse']): DadosPassagem => ({
  veiculo: { id: 'v1', placa: 'TST1A23', descricao: 'Marca Picape', kmAtual: 18_000 },
  posse,
  candidatos: [],
});
const posse = (comVoce: boolean) => ({
  id: 'p1',
  veiculoId: 'v1',
  condutorId: 'c1',
  condutorNome: 'Outro Teste',
  inicio: new Date('2026-11-03T12:00:00Z'),
  kmInicio: null,
  comVoce,
});

describe('TelaPassagem', () => {
  it('modos, com quem está e o formulário do modo', () => {
    const html = renderToStaticMarkup(
      <TelaPassagem modo="devolvi" dados={dados(posse(false))} chave="k" meuNome="Eu" />,
    );
    expect(html).toContain('Veículo · TST-1A23');
    expect(html).toMatch(/aria-current="page"[^>]*href="\/campo\/passagem\?modo=devolvi"/);
    expect(html).toContain('Outro Teste · desde 03/11');
    expect(html).toContain('não está com você');
    expect(html).toContain('Devolvi o veículo nas mesmas condições');
    expect(html).not.toContain('simulad');
  });

  it('com você e sem posse', () => {
    expect(
      renderToStaticMarkup(
        <TelaPassagem modo="passar" dados={dados(posse(true))} chave="k" meuNome="Eu" />,
      ),
    ).toContain('Você · desde 03/11');
    const livre = renderToStaticMarkup(
      <TelaPassagem modo="peguei" dados={dados(null)} chave="k" meuNome="Eu" />,
    );
    expect(livre).toContain('ninguém (no pátio)');
    expect(livre).not.toContain('role="status"');
  });
});
