// Cliente da API de acessos (#56): login por celular, "Pessoas e senhas" e troca de senha.
// Só no servidor (o token do Logto não vai ao navegador). Respostas validadas com zod (R7).
import { ROLES } from '@frota/auth';
import { z } from 'zod';
import { ApiError } from '../usuarios/api';

export { ApiError };

export const identificarSchema = z
  .object({
    situacao: z.enum(['ok', 'nao_cadastrado', 'inativo', 'sem_acesso', 'bloqueado']),
    login_hint: z.string().optional(),
    ate: z.string().optional(),
  })
  .transform(({ login_hint, ...resto }) => ({ ...resto, loginHint: login_hint }));
export interface RespostaIdentificar {
  situacao: z.output<typeof identificarSchema>['situacao'];
  loginHint?: string;
  ate?: string;
}

export const SITUACOES_ACESSO = [
  'ativo',
  'aguardando_nova_senha',
  'bloqueado',
  'sem_acesso',
] as const;
export type SituacaoAcesso = (typeof SITUACOES_ACESSO)[number];

const acessoSchema = z
  .object({
    pessoa_id: z.string(),
    nome: z.string(),
    papel: z.enum(ROLES),
    departamento: z.string().nullable(),
    telefones: z.array(z.string()),
    situacao: z.enum(SITUACOES_ACESSO),
    ultimo_acesso_em: z.string().nullable(),
    voce: z.boolean(),
  })
  .transform(({ pessoa_id, ultimo_acesso_em, ...resto }) => ({
    ...resto,
    pessoaId: pessoa_id,
    ultimoAcessoEm: ultimo_acesso_em,
  }));
export type Acesso = z.output<typeof acessoSchema>;
const listaSchema = z.object({ itens: z.array(acessoSchema), total: z.number() });

export const resetSchema = z
  .object({
    senha_temporaria: z.string().regex(/^\d{6}$/),
    telefones: z.array(z.string()),
    fora_da_filial: z.boolean(),
    conta_criada: z.boolean(),
    desbloqueio_imediato: z.boolean(),
  })
  .transform((r) => ({
    senhaTemporaria: r.senha_temporaria,
    telefones: r.telefones,
    foraDaFilial: r.fora_da_filial,
    contaCriada: r.conta_criada,
    desbloqueioImediato: r.desbloqueio_imediato,
  }));
export type ResultadoReset = z.output<typeof resetSchema>;

const meSchema = z
  .object({ nome: z.string().nullable(), trocar_senha: z.boolean().optional() })
  .transform((m) => ({ nome: m.nome, trocarSenha: m.trocar_senha ?? false }));
export type Me = z.output<typeof meSchema>;

const filiaisSchema = z.array(z.object({ id: z.string(), nome: z.string() }));

function mensagemDeErro(corpo: unknown): string | undefined {
  const { message, erros } = (corpo ?? {}) as {
    message?: string | string[];
    erros?: { mensagem: string }[];
  };
  if (Array.isArray(erros) && erros.length > 0) return erros.map((e) => e.mensagem).join(' ');
  if (Array.isArray(message)) return message.join(' ');
  return typeof message === 'string' ? message : undefined;
}

export class AcessosApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  /** Rota pública: não manda token. */
  async identificar(celular: string): Promise<RespostaIdentificar> {
    return identificarSchema.parse(
      await this.chamar('POST', '/auth/identificar', { celular }, false),
    );
  }

  async listar(opts: { filialId?: string; busca?: string } = {}) {
    const q = new URLSearchParams();
    if (opts.filialId) q.set('filial_id', opts.filialId);
    if (opts.busca) q.set('busca', opts.busca);
    const texto = q.toString();
    return listaSchema.parse(await this.chamar('GET', `/acessos${texto ? `?${texto}` : ''}`));
  }

  async resetar(pessoaId: string): Promise<ResultadoReset> {
    return resetSchema.parse(
      await this.chamar('POST', `/acessos/${encodeURIComponent(pessoaId)}/reset`),
    );
  }

  /** Filtro de filial da gestão de frota (GET /filiais da API). */
  async filiais(): Promise<{ id: string; nome: string }[]> {
    return filiaisSchema.parse(await this.chamar('GET', '/filiais'));
  }

  async me(): Promise<Me> {
    return meSchema.parse(await this.chamar('GET', '/me'));
  }

  async trocarSenha(novaSenha: string, senhaAtual?: string): Promise<void> {
    await this.chamar('POST', '/me/senha', {
      nova_senha: novaSenha,
      ...(senhaAtual ? { senha_atual: senhaAtual } : {}),
    });
  }

  private async chamar(
    metodo: string,
    caminho: string,
    corpo?: unknown,
    comToken = true,
  ): Promise<unknown> {
    const token = comToken ? await this.obterToken() : undefined;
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
    if (res.status === 204) return undefined;
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return json;
  }
}
