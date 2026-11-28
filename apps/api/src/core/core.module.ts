import { createDb } from '@frota/db';
import {
  Global,
  Inject,
  Module,
  type DynamicModule,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { Config } from '../config/config';
import { AuditoriaService } from './auditoria.service';
import { CONEXAO, CONFIG, DB, type Conexao } from './tokens';

export interface OpcoesCore {
  config: Config;
  /** Para testes: conexão pronta (ex.: Db falso). Sem ela, conecta em DATABASE_URL. */
  conexao?: Conexao;
}

/** Config, banco e auditoria, disponíveis em todos os módulos. */
@Global()
@Module({})
export class CoreModule implements OnApplicationShutdown {
  constructor(@Inject(CONEXAO) private readonly conexao: Conexao) {}

  static forRoot({ config, conexao }: OpcoesCore): DynamicModule {
    return {
      module: CoreModule,
      providers: [
        { provide: CONFIG, useValue: config },
        {
          provide: CONEXAO,
          useFactory: () => conexao ?? createDb(config.DATABASE_URL),
        },
        { provide: DB, useFactory: (c: Conexao) => c.db, inject: [CONEXAO] },
        AuditoriaService,
      ],
      exports: [CONFIG, CONEXAO, DB, AuditoriaService],
    };
  }

  async onApplicationShutdown() {
    await this.conexao.sql.end({ timeout: 5 });
  }
}
