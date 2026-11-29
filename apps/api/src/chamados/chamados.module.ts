import { Module } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { AgenteClient } from '../lib/agente.client';
import { ChamadosController } from './chamados.controller';
import { ChamadosRepositorio, ChamadosRepositorioDrizzle } from './chamados.repositorio';
import { AGENTE_CHAMADOS, ChamadosService } from './chamados.service';

/** C1: o PATCH espera o agente por no máximo 10 s (falha não desfaz a mudança). */
export const criarAgenteChamados = (c: Config) =>
  new AgenteClient({
    url: c.AGENTE_URL,
    notificacaoToken: c.AGENTE_NOTIFICACAO_TOKEN,
    timeoutMs: 10_000,
  });

@Module({
  controllers: [ChamadosController],
  providers: [
    { provide: ChamadosRepositorio, useClass: ChamadosRepositorioDrizzle },
    { provide: AGENTE_CHAMADOS, useFactory: criarAgenteChamados, inject: [CONFIG] },
    ChamadosService,
  ],
  exports: [ChamadosService],
})
export class ChamadosModule {}
