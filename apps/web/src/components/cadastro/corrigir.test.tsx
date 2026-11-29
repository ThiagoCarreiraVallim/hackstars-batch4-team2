import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { filiais, pessoa, setores, veiculo } from '@/lib/cadastro/__fixtures__/cadastro';

vi.mock('@/lib/cadastro/acoes', () => ({
  corrigirPessoa: async () => ({ ok: null }),
  corrigirVeiculo: async () => ({ ok: null }),
}));
const { CorrigirPessoa, CorrigirVeiculo } = await import('./corrigir');

describe('Corrigir', () => {
  it('fechado mostra só o botão', () => {
    const p = renderToStaticMarkup(
      <CorrigirPessoa pessoa={pessoa} filiais={filiais} setores={setores} />,
    );
    const v = renderToStaticMarkup(
      <CorrigirVeiculo veiculo={veiculo} filiais={filiais} setores={setores} />,
    );
    for (const html of [p, v]) {
      expect(html).toContain('Corrigir');
      expect(html).not.toContain('Salvar correção');
    }
  });
});
