import { Global, Module } from '@nestjs/common';
import type { Config } from '../config/config';
import { CONFIG } from '../core/tokens';
import { Armazenamento, criarArmazenamento } from './armazenamento';
import { EvidenciasService } from './evidencias.service';

/** Storage de evidências (local ou S3, por STORAGE_DRIVER), disponível em todos os módulos. */
@Global()
@Module({
  providers: [
    { provide: Armazenamento, useFactory: (c: Config) => criarArmazenamento(c), inject: [CONFIG] },
    EvidenciasService,
  ],
  exports: [Armazenamento, EvidenciasService],
})
export class ArmazenamentoModule {}
