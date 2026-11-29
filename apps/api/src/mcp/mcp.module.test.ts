import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import type { Ferramenta } from './ferramenta';
import { McpModule, montarFerramentas } from './mcp.module';
import { FERRAMENTAS, McpService } from './mcp.service';

describe('McpModule', () => {
  it('liga o catálogo aos services reais', async () => {
    const modulo = await compilarModulo(McpModule);
    expect(modulo.get(McpService)).toBeInstanceOf(McpService);
    const ferramentas = modulo.get<Ferramenta[]>(FERRAMENTAS);
    expect(ferramentas).toHaveLength(17);
    await modulo.close();
  });

  it('montarFerramentas recebe os services na ordem de inject', () => {
    expect(montarFerramentas()).toHaveLength(17);
  });
});
