import { describe, expect, it, vi } from 'vitest';
import { ABAS_CADASTRO } from '@/lib/cadastro/abas';

vi.mock('@/lib/cadastro/acoes', () => ({}));
const { COMPONENTES_ABA } = await import('./registro');

describe('registro das abas', () => {
  it('toda aba de ABAS_CADASTRO tem componente', () => {
    expect(Object.keys(COMPONENTES_ABA).sort()).toEqual(ABAS_CADASTRO.map((a) => a.id).sort());
  });
});
