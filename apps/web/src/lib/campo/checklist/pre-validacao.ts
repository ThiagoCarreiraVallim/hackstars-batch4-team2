// Pré-validação de cada foto logo depois da captura (#86), lado do navegador: chama a rota do
// Next (pre-validacao-servidor.ts); sem rede, timeout ou erro, a foto fica "Vamos conferir
// depois". Sem dependência de servidor: entra no bundle do cliente.
import { z } from 'zod';

export type SituacaoPreValidacao = 'aprovada' | 'reprovada' | 'indefinida';

export interface PreValidacao {
  situacao: SituacaoPreValidacao;
  motivo: string | null;
  dicas: string[];
  /** validacao_token da API (vai no envio final); null = sem análise. */
  token: string | null;
}

export const TEXTO_SEM_REDE = 'Sem internet agora. Vamos conferir depois.';
export const TEXTO_SEM_ANALISE = 'Não deu para analisar agora. Vamos conferir depois.';

export const indefinida = (motivo: string): PreValidacao => ({
  situacao: 'indefinida',
  motivo,
  dicas: [],
  token: null,
});

/** Resposta da API (snake_case). Situação desconhecida vira indefinida. */
export const preValidacaoSchema = z
  .object({
    situacao: z.enum(['aprovada', 'reprovada', 'indefinida']).catch('indefinida'),
    motivo: z.string().max(300).nullish(),
    dicas: z.array(z.string().max(300)).max(5).nullish().catch(null),
    validacao_token: z.string().max(8000).nullish(),
  })
  .transform((r): PreValidacao => ({
    situacao: r.situacao,
    motivo: r.motivo ?? null,
    dicas: r.dicas ?? [],
    token: r.situacao === 'indefinida' ? null : (r.validacao_token ?? null),
  }));

export type RespostaPreValidacao =
  { ok: true; resultado: PreValidacao } | { ok: false; status: number; mensagem: string };

export const TIMEOUT_NAVEGADOR_MS = 12_000;

/** No navegador: manda a foto para a rota do Next. Nunca rejeita. */
export async function preValidarNoNavegador(
  entrada: { blob: Blob; posicao: string; fotoExigidaId: string | null; veiculoId: string },
  {
    http = globalThis.fetch,
    online = globalThis.navigator?.onLine ?? true,
    timeoutMs = TIMEOUT_NAVEGADOR_MS,
  }: { http?: typeof fetch; online?: boolean; timeoutMs?: number } = {},
): Promise<PreValidacao> {
  if (!online) return indefinida(TEXTO_SEM_REDE);
  const form = new FormData();
  form.set('arquivo', entrada.blob, `${entrada.posicao}.jpg`);
  form.set('posicao', entrada.posicao);
  if (entrada.fotoExigidaId) form.set('foto_exigida_id', entrada.fotoExigidaId);
  form.set('veiculo_id', entrada.veiculoId);
  try {
    const res = await http('/campo/checklist/pre-validar', {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return indefinida(TEXTO_SEM_ANALISE);
    const corpo = (await res.json()) as RespostaPreValidacao;
    return corpo.ok ? corpo.resultado : indefinida(TEXTO_SEM_ANALISE);
  } catch {
    return indefinida(TEXTO_SEM_REDE);
  }
}
