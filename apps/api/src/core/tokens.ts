// Tokens de injeção compartilhados. Use com @Inject(CONFIG) / @Inject(DB).
import type { createDb } from '@frota/db';

/** `Config` validada (src/config/config.ts). */
export const CONFIG = Symbol('CONFIG');
/** Cliente Drizzle (`Db` de @frota/db). */
export const DB = Symbol('DB');
/** Conexão completa `{ db, sql }`, para fechar no shutdown. */
export const CONEXAO = Symbol('CONEXAO');

export type Conexao = ReturnType<typeof createDb>;
