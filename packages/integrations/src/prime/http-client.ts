import type { z } from 'zod';
import {
  listaAbastecimentosSchema,
  statusBloqueioSchema,
  type Abastecimento,
  type FiltroAbastecimentos,
  type PrimeClient,
  type StatusBloqueio,
} from './prime.schema';

export class PrimeApiError extends Error {
  constructor(
    message: string,
    readonly status: number | null,
  ) {
    super(message);
    this.name = 'PrimeApiError';
  }
}

export interface HttpPrimeClientOptions {
  baseUrl: string;
  token: string;
  /** Injetável para testes. */
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/** Cliente HTTP do Prime. Toda resposta é validada com zod antes de ser usada (R7). */
export class HttpPrimeClient implements PrimeClient {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: HttpPrimeClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.fetchImpl = options.fetch ?? fetch;
  }

  async listarAbastecimentos(filtro: FiltroAbastecimentos): Promise<Abastecimento[]> {
    const query = new URLSearchParams({
      desde: filtro.desde.toISOString(),
      ate: filtro.ate.toISOString(),
    });
    if (filtro.placa) query.set('placa', filtro.placa);
    const body = await this.request(
      'GET',
      `/v1/abastecimentos?${query}`,
      listaAbastecimentosSchema,
    );
    return body.dados;
  }

  consultarBloqueio(placa: string): Promise<StatusBloqueio> {
    return this.request('GET', this.bloqueioPath(placa), statusBloqueioSchema);
  }

  bloquearAbastecimento(placa: string, motivo: string): Promise<StatusBloqueio> {
    return this.request('PUT', this.bloqueioPath(placa), statusBloqueioSchema, { motivo });
  }

  liberarAbastecimento(placa: string): Promise<StatusBloqueio> {
    return this.request('DELETE', this.bloqueioPath(placa), statusBloqueioSchema);
  }

  private bloqueioPath(placa: string) {
    return `/v1/veiculos/${encodeURIComponent(placa)}/bloqueio`;
  }

  private async request<S extends z.ZodType>(
    method: string,
    path: string,
    schema: S,
    body?: unknown,
  ): Promise<z.infer<S>> {
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${this.options.token}`,
          accept: 'application/json',
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.options.timeoutMs ?? 10_000),
      });
    } catch (error) {
      throw new PrimeApiError(`Prime indisponível: ${(error as Error).message}`, null);
    }

    if (!response.ok) {
      throw new PrimeApiError(
        `Prime respondeu ${response.status} em ${method} ${path}`,
        response.status,
      );
    }

    const parsed = schema.safeParse(await response.json());
    if (!parsed.success) {
      throw new PrimeApiError(
        `Resposta inválida do Prime em ${method} ${path}: ${parsed.error.message}`,
        response.status,
      );
    }
    return parsed.data;
  }
}
