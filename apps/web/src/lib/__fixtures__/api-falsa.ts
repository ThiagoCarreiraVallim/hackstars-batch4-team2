// API falsa para testes: responde por "MÉTODO /caminho" (sem a query) com o corpo dado, ou com
// erro { status, message }. Guarda as chamadas (método, caminho com query e corpo).
import { IndicadoresApi } from '../metas/api';

export interface Falha {
  status: number;
  message: string;
}
export type Rotas = Record<string, unknown>;

export const falha = (status: number, message: string): Falha & { __falha: true } => ({
  status,
  message,
  __falha: true,
});

export function apiFalsa(rotas: Rotas) {
  const chamadas: { metodo: string; caminho: string; corpo?: unknown }[] = [];
  const http = (async (url: string, init?: RequestInit) => {
    const metodo = init?.method ?? 'GET';
    const caminho = url.replace('http://api', '');
    chamadas.push({
      metodo,
      caminho,
      corpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const chave = `${metodo} ${caminho.split('?')[0]}`;
    if (!(chave in rotas))
      return new Response(JSON.stringify({ message: 'não achei' }), { status: 404 });
    const r = rotas[chave] as { __falha?: true; status?: number; message?: string };
    if (r && typeof r === 'object' && r.__falha)
      return new Response(JSON.stringify({ message: r.message }), { status: r.status });
    return new Response(JSON.stringify(r), { status: 200 });
  }) as unknown as typeof fetch;
  return { api: new IndicadoresApi('http://api', async () => undefined, http), chamadas };
}
