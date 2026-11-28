// A API fala snake_case no JSON (contrato do agente em apps/agent/agent/backend/http.py);
// o código, o Drizzle e @frota/domain usam camelCase. A conversão acontece só na borda:
// ZodPipe (entrada) e SnakeCaseInterceptor (saída).

export const paraSnake = (chave: string) => chave.replace(/[A-Z]/g, (l) => `_${l.toLowerCase()}`);
export const paraCamel = (chave: string) =>
  chave.replace(/_([a-z0-9])/g, (_, l) => l.toUpperCase());

function ehObjetoSimples(valor: unknown): valor is Record<string, unknown> {
  if (valor === null || typeof valor !== 'object') return false;
  const proto = Object.getPrototypeOf(valor);
  return proto === Object.prototype || proto === null;
}

function converter(valor: unknown, chave: (k: string) => string): unknown {
  if (Array.isArray(valor)) return valor.map((v) => converter(v, chave));
  if (!ehObjetoSimples(valor)) return valor; // Date, Buffer, primitivos
  return Object.fromEntries(Object.entries(valor).map(([k, v]) => [chave(k), converter(v, chave)]));
}

/** Converte as chaves (recursivo) para snake_case. Date e outros objetos ficam como estão. */
export const chavesParaSnake = <T>(valor: T): unknown => converter(valor, paraSnake);
/** Converte as chaves (recursivo) para camelCase. */
export const chavesParaCamel = <T>(valor: T): unknown => converter(valor, paraCamel);
