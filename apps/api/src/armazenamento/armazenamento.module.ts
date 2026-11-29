import { Global, Module } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { Armazenamento, criarArmazenamento } from './armazenamento';
import { ArquivosTemporariosController } from './arquivos-temporarios.controller';
import { ArquivosTemporariosService } from './arquivos-temporarios';
import { EvidenciasService } from './evidencias.service';

/**
 * Storage de evidências (local ou S3, por STORAGE_DRIVER), disponível em todos os módulos.
 * Também guarda os relatórios do agente (`relatorios/`, #102) com link temporário.
 */
@Global()
@Module({
  controllers: [ArquivosTemporariosController],
  providers: [
    { provide: Armazenamento, useFactory: (c: Config) => criarArmazenamento(c), inject: [CONFIG] },
    EvidenciasService,
    ArquivosTemporariosService,
  ],
  exports: [Armazenamento, EvidenciasService, ArquivosTemporariosService],
})
export class ArmazenamentoModule {}
