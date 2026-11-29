import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PALETA, corDaSerie, fontes } from './marca';

describe('marca', () => {
  it('as fontes Inter existem no node_modules', () => {
    const f = fontes();
    expect(f.regular).toMatch(/Inter_400Regular\.ttf$/);
    expect(f.negrito).toMatch(/Inter_700Bold\.ttf$/);
    expect(existsSync(f.regular) && existsSync(f.negrito)).toBe(true);
  });

  it('cor fixa por categoria conhecida; as outras seguem a paleta', () => {
    expect(corDaSerie('Combustível', 5)).toBe(PALETA[0]);
    expect(corDaSerie('Locação', 0)).toBe(PALETA[2]);
    expect(corDaSerie('Outra', 1)).toBe(PALETA[1]);
    expect(corDaSerie(undefined, 7)).toBe(PALETA[1]);
  });
});
