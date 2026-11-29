import { describe, expect, it } from 'vitest';
import { compilarModulo } from '../__fixtures__/modulo';
import { McpService } from '../mcp/mcp.service';
import { DashboardsModule } from './dashboards.module';
import { DashboardsRepositorio, DashboardsRepositorioDrizzle } from './dashboards.repositorio';
import { DashboardsService } from './dashboards.service';

describe('DashboardsModule', () => {
  it('liga o service ao repositório Drizzle e ao McpService do /mcp', async () => {
    const modulo = await compilarModulo(DashboardsModule);
    expect(modulo.get(DashboardsRepositorio)).toBeInstanceOf(DashboardsRepositorioDrizzle);
    expect(modulo.get(DashboardsService)).toBeInstanceOf(DashboardsService);
    expect(modulo.get(McpService, { strict: false })).toBeInstanceOf(McpService);
    await modulo.close();
  });
});
