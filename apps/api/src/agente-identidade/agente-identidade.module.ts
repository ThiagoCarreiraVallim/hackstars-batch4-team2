import { Module } from '@nestjs/common';
import { AgenteIdentidadeController } from './agente-identidade.controller';
import {
  AgenteIdentidadeRepositorio,
  AgenteIdentidadeRepositorioDrizzle,
} from './agente-identidade.repositorio';
import { AgenteIdentidadeService } from './agente-identidade.service';

/** /agente/identidade, /agente/consentimento e /agente/perguntas (#100). */
@Module({
  controllers: [AgenteIdentidadeController],
  providers: [
    { provide: AgenteIdentidadeRepositorio, useClass: AgenteIdentidadeRepositorioDrizzle },
    AgenteIdentidadeService,
  ],
})
export class AgenteIdentidadeModule {}
