// Adaptador de `GET /checklists/:id/validacao` (validação das fotos pelo AWS Rekognition,
// issue #53 §7). Zod tolerante: aceita os nomes da API (ok/alerta/reprovada, `motivos[]`,
// `km_lido` por foto) e os da issue #54 (aprovada/recusada, `motivo`, `km_lido` no topo).
// Se o formato mudar, só este arquivo muda. A validação não sugere dano.
import { z } from 'zod';

export type SituacaoValidacao = 'pendente' | 'aprovada' | 'alerta' | 'recusada';

const situacaoSchema = z.string().transform((s): SituacaoValidacao => {
  if (s === 'ok' || s === 'aprovada') return 'aprovada';
  if (s === 'reprovada' || s === 'recusada') return 'recusada';
  if (s === 'alerta') return 'alerta';
  return 'pendente';
});

const kmSchema = z.number().int().nonnegative().nullish().catch(null);

const fotoSchema = z.object({
  foto_id: z.string().nullish(),
  posicao: z.string(),
  situacao: situacaoSchema,
  motivo: z.string().nullish(),
  motivos: z
    .array(z.object({ codigo: z.string().nullish(), mensagem: z.string() }))
    .nullish()
    .catch(null),
  km_lido: kmSchema,
});

export const validacaoSchema = z
  .object({
    checklist_id: z.string(),
    situacao: situacaoSchema,
    km_lido: kmSchema,
    fotos: z.array(fotoSchema).default([]),
  })
  .transform((v) => {
    // a API manda todas as fotos em ordem de envio: vale a mais recente de cada posição
    const ultimas = [...new Map(v.fotos.map((f) => [f.posicao, f])).values()];
    const fotos = ultimas.map((f) => ({
      fotoId: f.foto_id ?? null,
      posicao: f.posicao,
      situacao: f.situacao,
      motivo: f.motivo || f.motivos?.map((m) => m.mensagem).join(' ') || null,
    }));
    const kmFoto = v.fotos.find((f) => f.km_lido != null)?.km_lido ?? null;
    return {
      checklistId: v.checklist_id,
      situacao: v.situacao,
      kmLido: v.km_lido ?? kmFoto,
      fotos,
    };
  });
export type Validacao = z.output<typeof validacaoSchema>;

/** Enquanto a rota não existe (404) ou a IA não respondeu: tudo pendente. */
export function validacaoPendente(checklistId: string, posicoes: string[]): Validacao {
  return {
    checklistId,
    situacao: 'pendente',
    kmLido: null,
    fotos: posicoes.map((posicao) => ({
      fotoId: null,
      posicao,
      situacao: 'pendente',
      motivo: null,
    })),
  };
}

/** Garante uma linha por posição enviada (a API pode ainda não ter todas). */
export function completarPosicoes(v: Validacao, posicoes: string[]): Validacao {
  const faltam = posicoes.filter((p) => !v.fotos.some((f) => f.posicao === p));
  return {
    ...v,
    fotos: [
      ...v.fotos,
      ...faltam.map((posicao) => ({
        fotoId: null,
        posicao,
        situacao: 'pendente' as const,
        motivo: null,
      })),
    ],
  };
}

export const INTERVALO_VALIDACAO_MS = 3000;
export const LIMITE_VALIDACAO_MS = 90_000;

/** Continua o polling? Para quando nada está pendente ou o tempo acabou. */
export function continuarPolling(v: Validacao, inicioMs: number, agoraMs: number): boolean {
  if (agoraMs - inicioMs >= LIMITE_VALIDACAO_MS) return false;
  return v.fotos.some((f) => f.situacao === 'pendente') || v.fotos.length === 0;
}

/** Km lido pela IA que diverge mais de 50 km do digitado (card "Km do painel"). */
export function kmDivergente(kmLido: number | null, kmDigitado: number): number | null {
  if (kmLido == null) return null;
  return Math.abs(kmLido - kmDigitado) > 50 ? kmLido : null;
}
