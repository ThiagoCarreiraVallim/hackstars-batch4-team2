import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/cadastro/filiais-postos-acoes', () => ({ acaoCorrigirPosto: vi.fn() }));

const { AbaPostos } = await import('./aba-postos');

const t = new Date('2026-11-29T12:00:00Z');

describe('AbaPostos', () => {
  it('mostra posto, distância, selo, preço com vírgula e "provisório" só no do RPA', () => {
    const html = renderToStaticMarkup(
      <AbaPostos
        postos={[
          {
            id: 'p1',
            nome: 'Posto Trevo',
            endereco: 'Av. Simulada, 100',
            cidade: 'Sinop',
            distanciaKm: 2.5,
            selo: 'melhor_escolha',
            simulado: true,
            precos: [
              { produto: 'gasolina', preco: 6.39, atualizadoEm: t, origem: 'rpa' },
              { produto: 'diesel', preco: 5.99, atualizadoEm: t, origem: 'manual' },
            ],
          },
        ]}
      />,
    );
    expect(html).toContain('Posto Trevo');
    expect(html).toContain('Av. Simulada, 100');
    expect(html).toContain('2,5 km');
    expect(html).toContain('Melhor escolha');
    expect(html).toContain('R$ 6,39');
    expect(html).toContain('R$ 5,99');
    expect(html.match(/provisório/g)).toHaveLength(1);
    expect(html).toContain('Diesel S10');
    expect(html).toContain('Corrigir');
    expect(html).toContain('O condutor vê o preço do litro');
  });
});
