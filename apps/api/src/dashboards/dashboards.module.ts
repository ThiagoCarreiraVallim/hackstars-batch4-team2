import { Module } from '@nestjs/common';
import { McpModule } from '../mcp/mcp.module';
import { DashboardsController } from './dashboards.controller';
import { DashboardsRepositorio, DashboardsRepositorioDrizzle } from './dashboards.repositorio';
import { DashboardsService } from './dashboards.service';

/** Dashboards salvos (#107): os widgets rodam as ferramentas do /mcp com a sessão de quem vê. */
@Module({
  imports: [McpModule],
  controllers: [DashboardsController],
  providers: [
    { provide: DashboardsRepositorio, useClass: DashboardsRepositorioDrizzle },
    DashboardsService,
  ],
})
export class DashboardsModule {}
