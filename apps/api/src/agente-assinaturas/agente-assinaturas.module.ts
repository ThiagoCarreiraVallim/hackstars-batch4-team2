import { Module } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { AgenteAssinaturasController } from './agente-assinaturas.controller';
import {
  AgenteAssinaturasRepositorio,
  AgenteAssinaturasRepositorioDrizzle,
} from './agente-assinaturas.repositorio';
import { AgenteAssinaturasService } from './agente-assinaturas.service';
import {
  AGENTE_RESUMOS,
  OPCOES_RESUMOS,
  ResumosAgendadosService,
  criarAgenteResumos,
  opcoesResumos,
} from './resumos-agendados.service';

/** GET e PUT /agente/assinaturas e o tick dos resumos agendados por WhatsApp (#104). */
@Module({
  controllers: [AgenteAssinaturasController],
  providers: [
    { provide: AgenteAssinaturasRepositorio, useClass: AgenteAssinaturasRepositorioDrizzle },
    { provide: AGENTE_RESUMOS, useFactory: (c: Config) => criarAgenteResumos(c), inject: [CONFIG] },
    { provide: OPCOES_RESUMOS, useFactory: (c: Config) => opcoesResumos(c), inject: [CONFIG] },
    AgenteAssinaturasService,
    ResumosAgendadosService,
  ],
})
export class AgenteAssinaturasModule {}
