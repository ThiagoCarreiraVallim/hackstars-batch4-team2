// App completo para testes HTTP (supertest) sem banco e sem Logto:
// repositórios em memória, verificador falso e auditoria espiã.
//   Authorization: Bearer jwt:<sub>[:papel]  → pessoa do Logto
//   Authorization: Bearer <API_SERVICE_TOKEN> → agente/MCP
import type { VerifiedToken } from '@frota/auth';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { vi } from 'vitest';
import { configurarApp } from '../app';
import { AppModule } from '../app.module';
import { Armazenamento } from '../armazenamento/armazenamento';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';
import { VERIFICADOR } from '../auth/verificador';
import { AuditoriaService } from '../core/auditoria.service';
import type { Conexao } from '../core/tokens';
import { GestaoUsuariosRepositorio } from '../gestao-usuarios/gestao-usuarios.repositorio';
import { VeiculosRepositorio } from '../veiculos/veiculos.repositorio';
import { ArmazenamentoMemoria } from './armazenamento';
import { configTeste, ENV_TESTE } from './config';
import { GestaoUsuariosRepositorioFalso } from './gestao-usuarios';
import { UsuariosRepositorioFalso } from './usuarios';
import { VeiculosRepositorioFalso } from './veiculos';

export const TOKEN_SERVICO = `Bearer ${ENV_TESTE.API_SERVICE_TOKEN}`;
export const tokenPessoa = (sub = 'sub-teste', papel = 'gestao_frota') =>
  `Bearer jwt:${sub}:${papel}`;

async function verificarFalso(token: string): Promise<VerifiedToken> {
  const [tipo, sub, papel] = token.split(':');
  if (tipo !== 'jwt' || !sub) throw new Error('token inválido');
  return { sub, clientId: 'web', scopes: [], roles: papel ? [papel] : [], payload: { sub } };
}

export interface AppTeste {
  app: INestApplication;
  veiculos: VeiculosRepositorioFalso;
  usuarios: UsuariosRepositorioFalso;
  /** Logto em memória da gestão de usuários (/usuarios). */
  gestaoUsuarios: GestaoUsuariosRepositorioFalso;
  auditoria: { registrar: ReturnType<typeof vi.fn> };
  /** `db.execute` falso usado pelo /saude. */
  db: { execute: ReturnType<typeof vi.fn> };
  /** Storage em memória (fotos gravadas pelos testes). */
  armazenamento: ArmazenamentoMemoria;
}

export interface OpcoesAppTeste {
  /** Troca providers (ex.: repositório Drizzle → falso): [[Token, valor], ...]. */
  provedores?: [token: unknown, valor: unknown][];
  /** Variáveis extras de ambiente (ex.: `{ AUTH_DISABLED: '1' }`). */
  env?: Record<string, string>;
}

export async function criarAppTeste(opcoes: OpcoesAppTeste = {}): Promise<AppTeste> {
  const veiculos = new VeiculosRepositorioFalso();
  const usuarios = new UsuariosRepositorioFalso();
  const gestaoUsuarios = new GestaoUsuariosRepositorioFalso();
  const auditoria = { registrar: vi.fn().mockResolvedValue(undefined) };
  const db = { execute: vi.fn().mockResolvedValue([]) };
  const armazenamento = new ArmazenamentoMemoria();
  const conexao = { db, sql: { end: async () => {} } } as unknown as Conexao;
  const config = configTeste({ NODE_ENV: 'test', ...opcoes.env });

  let construtor = Test.createTestingModule({
    imports: [AppModule.forRoot({ config, conexao })],
  })
    .overrideProvider(VeiculosRepositorio)
    .useValue(veiculos)
    .overrideProvider(UsuariosRepositorio)
    .useValue(usuarios)
    .overrideProvider(GestaoUsuariosRepositorio)
    .useValue(gestaoUsuarios)
    .overrideProvider(AuditoriaService)
    .useValue(auditoria)
    .overrideProvider(VERIFICADOR)
    .useValue(verificarFalso)
    .overrideProvider(Armazenamento)
    .useValue(armazenamento);
  for (const [token, valor] of opcoes.provedores ?? []) {
    construtor = construtor.overrideProvider(token).useValue(valor);
  }
  const modulo = await construtor.compile();

  const app = configurarApp(modulo.createNestApplication({ logger: false }), config);
  await app.init();
  return { app, veiculos, usuarios, gestaoUsuarios, auditoria, db, armazenamento };
}
