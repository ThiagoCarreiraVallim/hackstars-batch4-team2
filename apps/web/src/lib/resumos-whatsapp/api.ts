// Resumos no WhatsApp da pessoa logada (#104): `GET` e `PUT /agente/assinaturas` da API. A
// resposta passa por zod antes de chegar à tela.
import { TIPOS_RESUMO, type TipoResumo } from '@frota/domain';
import { z } from 'zod';
import { ApiError, mensagemDeErro } from '../usuarios/api';

export { ApiError };

const assinaturaSchema = z
  .object({
    tipo: z.enum(TIPOS_RESUMO),
    titulo: z.string(),
    descricao: z.string(),
    ativo: z.boolean(),
    agenda: z.string(),
    disponivel: z.boolean(),
    ultimo_envio_em: z.string().nullable(),
  })
  .transform(({ ultimo_envio_em, ...resto }) => ({ ...resto, ultimoEnvioEm: ultimo_envio_em }));

export const assinaturasSchema = z.object({
  whatsapp: z.object({ telefone: z.boolean(), consentimento: z.boolean() }),
  assinaturas: z.array(assinaturaSchema),
});

export type AssinaturaResumo = z.output<typeof assinaturaSchema>;
export type ResumosWhatsapp = z.output<typeof assinaturasSchema>;

export class ResumosWhatsappApi {
  constructor(
    private readonly baseUrl: string,
    private readonly obterToken: () => Promise<string | undefined>,
    private readonly http: typeof fetch = fetch,
  ) {}

  async listar(): Promise<ResumosWhatsapp> {
    return assinaturasSchema.parse(await this.chamar('GET'));
  }

  async alterar(tipo: TipoResumo, ativo: boolean): Promise<ResumosWhatsapp> {
    return assinaturasSchema.parse(await this.chamar('PUT', { itens: [{ tipo, ativo }] }));
  }

  private async chamar(metodo: 'GET' | 'PUT', corpo?: unknown): Promise<unknown> {
    const token = await this.obterToken();
    let res: Response;
    try {
      res = await this.http(`${this.baseUrl}/agente/assinaturas`, {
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
    const json: unknown = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new ApiError(res.status, mensagemDeErro(json) ?? `Falha na API (${res.status})`);
    }
    return json;
  }
}

/** O que falta para o resumo chegar, em pt-BR; null = nada falta. */
export function avisoWhatsapp(w: ResumosWhatsapp['whatsapp']): string | null {
  if (!w.telefone) {
    return 'Seu WhatsApp não está no cadastro. Peça à TI para incluir o número na sua conta.';
  }
  if (!w.consentimento) {
    return 'Para receber, mande uma mensagem ao assistente da frota no WhatsApp e responda SIM.';
  }
  return null;
}

/** Para a Minha conta: os resumos, nada (perfil sem resumo) ou a mensagem de erro. */
export async function carregarResumosConta(
  api: Pick<ResumosWhatsappApi, 'listar'>,
): Promise<{ resumos: ResumosWhatsapp | null; erro: string | null }> {
  try {
    const resumos = await api.listar();
    return { resumos: resumos.assinaturas.length ? resumos : null, erro: null };
  } catch {
    // seção secundária da página: API fora ou sem LOGTO_API_RESOURCE não derruba a conta
    return { resumos: null, erro: 'Não foi possível carregar os resumos agora.' };
  }
}
