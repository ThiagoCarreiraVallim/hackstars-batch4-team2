// App HTTP de UM módulo (supertest) sem banco e sem Logto: core + auth + o módulo, com os
// repositórios trocados por dublês. Mais leve que criarAppTeste() (app inteiro).
//   const t = await criarAppModulo(MultasModule, [[MultasRepositorio, repoFalso]]);
import type { VerifiedToken } from '@frota/auth';
import type { INestApplication, Type } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { vi } from 'vitest';
import { configurarApp } from '../app';
import { ArmazenamentoModule } from '../armazenamento/armazenamento.module';
import { AuthModule } from '../auth/auth.module';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';
import { VERIFICADOR } from '../auth/verificador';
import { SnakeCaseInterceptor } from '../comum/snake-case.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import { CoreModule } from '../core/core.module';
import type { Conexao } from '../core/tokens';
import { configTeste } from './config';
import { UsuariosRepositorioFalso } from './usuarios';

export { TOKEN_SERVICO, tokenPessoa } from './app';

/** Como o verificador falso de app.ts, mas o 4º pedaço vira escopos: jwt:sub:papel:esc1,esc2 */
async function verificarFalso(token: string): Promise<VerifiedToken> {
  const [tipo, sub, papel, escopos] = token.split(':');
  if (tipo !== 'jwt' || !sub) throw new Error('token inválido');
  return {
    sub,
    clientId: 'web',
    scopes: escopos ? escopos.split(',') : [],
    roles: papel ? [papel] : [],
    payload: { sub },
  };
}

export interface AppModulo {
  app: INestApplication;
  auditoria: { registrar: ReturnType<typeof vi.fn> };
  /** `usuarios` em memória (JIT): pré-cadastre filial e setores (C4) de quem chama. */
  usuarios: UsuariosRepositorioFalso;
  http: () => ReturnType<typeof request>;
  fechar: () => Promise<void>;
}

export async function criarAppModulo(
  modulo: Type,
  dubles: [token: unknown, valor: unknown][],
): Promise<AppModulo> {
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const usuarios = new UsuariosRepositorioFalso();
  const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
  const config = configTeste({ NODE_ENV: 'test' });
  let construtor = Test.createTestingModule({
    imports: [CoreModule.forRoot({ config, conexao }), AuthModule, modulo],
    providers: [{ provide: APP_INTERCEPTOR, useClass: SnakeCaseInterceptor }],
  })
    .overrideProvider(UsuariosRepositorio)
    .useValue(usuarios)
    .overrideProvider(AuditoriaService)
    .useValue(auditoria)
    .overrideProvider(VERIFICADOR)
    .useValue(verificarFalso);
  for (const [token, valor] of dubles) {
    construtor = construtor.overrideProvider(token).useValue(valor);
  }
  const compilado = await construtor.compile();
  const app = configurarApp(
    compilado.createNestApplication({ logger: false, rawBody: true }),
    config,
  );
  await app.init();
  return {
    app,
    auditoria,
    usuarios,
    http: () => request(app.getHttpServer()),
    fechar: () => app.close(),
  };
}

/** Compila o módulo com Db falso (sem conexão) e storage, para conferir os providers. */
export async function compilarModulo(modulo: Type) {
  const conexao = { db: {}, sql: { end: async () => {} } } as unknown as Conexao;
  return Test.createTestingModule({
    imports: [CoreModule.forRoot({ config: configTeste(), conexao }), ArmazenamentoModule, modulo],
  }).compile();
}
