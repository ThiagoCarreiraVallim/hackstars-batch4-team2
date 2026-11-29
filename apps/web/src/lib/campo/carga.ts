// Carga de cada card do /campo isolada: o erro de um card não derruba os outros.
import { ApiError } from './api';

export type Carga<T> = { ok: true; dado: T } | { ok: false; proibido: boolean };

export async function carregar<T>(fn: () => Promise<T>): Promise<Carga<T>> {
  try {
    return { ok: true, dado: await fn() };
  } catch (e) {
    return { ok: false, proibido: e instanceof ApiError && e.status === 403 };
  }
}
