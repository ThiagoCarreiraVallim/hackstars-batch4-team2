import type { Db } from '@frota/db';
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { sql } from 'drizzle-orm';
import { Publico } from '../auth/usuario-atual';
import { DB } from '../core/tokens';

@ApiTags('saude')
@Controller('saude')
export class SaudeController {
  constructor(@Inject(DB) private readonly db: Db) {}

  @Get()
  @Publico()
  @ApiOperation({ summary: 'Health check (sem token): API e banco' })
  async verificar() {
    let banco: 'ok' | 'erro' = 'ok';
    try {
      await this.db.execute(sql`select 1`);
    } catch {
      banco = 'erro';
    }
    return { status: banco === 'ok' ? 'ok' : 'degradado', banco };
  }
}
