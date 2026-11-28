import { Test } from '@nestjs/testing';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import { configTeste } from './config';

/** Compila um módulo com Core (Db falso) e storage, para conferir a injeção de dependência. */
export function compilarModulo(modulo: unknown) {
  const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
  return Test.createTestingModule({
    imports: [
      CoreModule.forRoot({ config: configTeste(), conexao }),
      ArmazenamentoModule,
      modulo as never,
    ],
  }).compile();
}
