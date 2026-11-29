// Visões salvas de quem está logado: na API (`/visoes-salvas`, só do dono) ou, na sessão
// simulada (dev, sem usuário no banco), em memória no servidor por papel. As duas seguem as
// mesmas regras (nome único sem caixa, até 50 por pessoa) e a resposta da API passa por zod.
import { z } from 'zod';
import { ApiError, mensagemDeErro } from '../usuarios/api';
import { MAX_VISOES_SALVAS, configVisaoSchema, type ConfigVisao } from './config';

export { ApiError };

export interface VisaoSalva {
  id: string;
  nome: string;
  config: ConfigVisao;
  atualizadoEm: string;
}

export const visaoSalvaSchema = z
  .object({
    id: z.string(),
    nome: z.string(),
    config: configVisaoSchema,
    criado_em: z.string(),
    atualizado_em: z.string(),
  })
  .transform(({ id, nome, config, atualizado_em }) => ({
    id,
    nome,
    config,
    atualizadoEm: atualizado_em,
  }));

export interface RepositorioVisoes {
  listar(): Promise<VisaoSalva[]>;
  criar(nome: string, config: ConfigVisao): Promise<VisaoSalva>;
  atualizar(id: string, dados: { nome?: string; config?: ConfigVisao }): Promise<VisaoSalva>;
  apagar(id: string): Promise<void>;
}

export class VisoesSalvasApi implements RepositorioVisoes {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar() {
    return z.array(visaoSalvaSchema).parse(await this.chamar('GET', '/visoes-salvas'));
  }

  async criar(nome: string, config: ConfigVisao) {
    return visaoSalvaSchema.parse(await this.chamar('POST', '/visoes-salvas', { nome, config }));
  }

  async atualizar(id: string, dados: { nome?: string; config?: ConfigVisao }) {
    return visaoSalvaSchema.parse(
      await this.chamar('PUT', `/visoes-salvas/${encodeURIComponent(id)}`, dados),
    );
  }

  async apagar(id: string) {
    await this.chamar('DELETE', `/visoes-salvas/${encodeURIComponent(id)}`);
  }

  private async chamar(metodo: string, caminho: string, corpo?: unknown): Promise<unknown> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}${caminho}`, {
        method: metodo,
        cache: 'no-store',
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
        },
        body: corpo === undefined ? undefined : JSON.stringify(corpo),
      });
    } catch {
      throw new ApiError(502, 'Não foi possível falar com a API. Ela está no ar?');
    }
    if (res.status === 204) return null;
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return json;
  }
}

const MEMORIA = new Map<string, VisaoSalva[]>();

/** Sessão simulada: visões em memória do servidor (somem ao reiniciar o `next dev`). */
export class VisoesSalvasMemoria implements RepositorioVisoes {
  constructor(
    private readonly dono: string,
    private readonly agora: () => Date = () => new Date(),
    private readonly loja: Map<string, VisaoSalva[]> = MEMORIA,
  ) {}

  private get lista(): VisaoSalva[] {
    let l = this.loja.get(this.dono);
    if (!l) this.loja.set(this.dono, (l = []));
    return l;
  }

  private emUso(nome: string, excetoId?: string) {
    return this.lista.some((v) => v.id !== excetoId && v.nome.toLowerCase() === nome.toLowerCase());
  }

  async listar() {
    return [...this.lista].sort((a, b) => b.atualizadoEm.localeCompare(a.atualizadoEm));
  }

  async criar(nome: string, config: ConfigVisao) {
    if (this.emUso(nome)) throw new ApiError(409, 'Já existe uma visão com esse nome.');
    if (this.lista.length >= MAX_VISOES_SALVAS) {
      throw new ApiError(
        422,
        `Você já tem ${MAX_VISOES_SALVAS} visões salvas. Apague alguma para salvar outra.`,
      );
    }
    const v = { id: crypto.randomUUID(), nome, config, atualizadoEm: this.agora().toISOString() };
    this.lista.push(v);
    return v;
  }

  async atualizar(id: string, dados: { nome?: string; config?: ConfigVisao }) {
    const v = this.lista.find((x) => x.id === id);
    if (!v) throw new ApiError(404, 'Visão não encontrada.');
    if (dados.nome !== undefined && this.emUso(dados.nome, id)) {
      throw new ApiError(409, 'Já existe uma visão com esse nome.');
    }
    Object.assign(v, dados, { atualizadoEm: this.agora().toISOString() });
    return v;
  }

  async apagar(id: string) {
    const i = this.lista.findIndex((x) => x.id === id);
    if (i < 0) throw new ApiError(404, 'Visão não encontrada.');
    this.lista.splice(i, 1);
  }
}

/** Nome para "Salvar" sem nome: "Visão N", o primeiro N livre. */
export function nomeAutomatico(existentes: { nome: string }[]): string {
  const usados = new Set(existentes.map((v) => v.nome.toLowerCase()));
  let n = existentes.length + 1;
  while (usados.has(`visão ${n}`)) n++;
  return `Visão ${n}`;
}
