// Validação das fotos do checklist por IA (F03, AWS Rekognition). Não depende do
// ChecklistsModule: a fila é a coluna checklist_fotos.validacao_ia.
import { Module } from '@nestjs/common';
import type { Config } from '../../config/config';
import { CONFIG } from '../../core/tokens';
import { AvisoFoto } from './aviso-foto';
import { ClienteVisao, criarClienteVisao } from './cliente-visao';
import { ValidacaoController } from './validacao.controller';
import {
  ValidacaoFotosRepositorio,
  ValidacaoFotosRepositorioDrizzle,
} from './validacao-fotos.repositorio';
import { ValidacaoFotosService } from './validacao-fotos.service';
import { ValidacaoFotosWorker } from './validacao-fotos.worker';

@Module({
  controllers: [ValidacaoController],
  providers: [
    { provide: ValidacaoFotosRepositorio, useClass: ValidacaoFotosRepositorioDrizzle },
    { provide: ClienteVisao, useFactory: (c: Config) => criarClienteVisao(c), inject: [CONFIG] },
    {
      provide: AvisoFoto,
      useFactory: (c: Config) =>
        new AvisoFoto({ url: c.AGENTE_URL, token: c.AGENTE_NOTIFICACAO_TOKEN }),
      inject: [CONFIG],
    },
    ValidacaoFotosService,
    ValidacaoFotosWorker,
  ],
})
export class ChecklistsIaModule {}
