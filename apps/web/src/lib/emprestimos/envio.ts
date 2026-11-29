// Envio do checklist de saída/devolução do empréstimo pelo /campo (servidor do Next): valida o
// multipart com zod, confere o SHA-256 de cada foto (R5) e chama POST /emprestimos/:id/checklist.
// A API confere de novo se a pessoa é o executor designado.
import { createHash } from 'node:crypto';
import { NIVEIS_COMBUSTIVEL } from '@frota/domain';
import { z } from 'zod';
import { MAXIMO_FOTOS, MIMES_FOTO, TAMANHO_MAXIMO_FOTO } from '../campo/checklist/envio';
import { EmprestimoApiError, type EmprestimosApi } from './api';

const sha256 = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-f0-9]{64}$/, 'SHA-256 inválido');
const coordenada = (lim: number) => z.number().min(-lim).max(lim).nullish();

export const dadosChecklistSchema = z.object({
  etapa: z.enum(['saida', 'devolucao']),
  km: z.number().int().min(0).nullable(),
  nivel_combustivel: z.enum(NIVEIS_COMBUSTIVEL).nullable(),
  respostas: z
    .array(z.object({ item: z.string().min(1).max(100), valor: z.enum(['sim', 'nao']) }))
    .max(100),
  observacoes: z.string().trim().max(2000).nullable(),
  fotos: z
    .array(
      z.object({
        posicao: z.string().regex(/^[a-z0-9_]{1,50}$/, 'posição inválida'),
        sha256,
        mimetype: z.enum(MIMES_FOTO),
        capturada_em: z.coerce.date(),
        latitude: coordenada(90),
        longitude: coordenada(180),
      }),
    )
    .max(MAXIMO_FOTOS),
});
export type DadosChecklist = z.output<typeof dadosChecklistSchema>;

export type ResultadoChecklist = { ok: true } | { ok: false; status: number; mensagens: string[] };

const falha = (status: number, ...mensagens: string[]): ResultadoChecklist => ({
  ok: false,
  status,
  mensagens,
});

const hashDe = (b: Buffer) => createHash('sha256').update(b).digest('hex');

export async function processarChecklistEmprestimo(
  form: FormData,
  emprestimoId: string,
  api: Pick<EmprestimosApi, 'checklist'>,
): Promise<ResultadoChecklist> {
  if (!z.uuid().safeParse(emprestimoId).success) return falha(404, 'Empréstimo não encontrado.');
  let json: unknown;
  try {
    json = JSON.parse(String(form.get('dados') ?? ''));
  } catch {
    return falha(400, 'Envio inválido.');
  }
  const lido = dadosChecklistSchema.safeParse(json);
  if (!lido.success) return falha(400, ...new Set(lido.error.issues.map((i) => i.message)));
  const d = lido.data;
  const arquivos = form.getAll('foto').filter((f): f is File => typeof f !== 'string');
  if (arquivos.length !== d.fotos.length) return falha(400, 'Fotos e dados não batem.');

  const fotos = [];
  for (const [i, arquivo] of arquivos.entries()) {
    const meta = d.fotos[i]!;
    if (arquivo.size > TAMANHO_MAXIMO_FOTO) return falha(400, 'Foto acima de 10 MB.');
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    if (hashDe(bytes) !== meta.sha256) return falha(400, 'A foto chegou diferente. Tire de novo.');
    fotos.push({
      posicao: meta.posicao,
      base64: bytes.toString('base64'),
      mimetype: meta.mimetype,
      sha256: meta.sha256,
      capturadaEm: meta.capturada_em,
      latitude: meta.latitude ?? null,
      longitude: meta.longitude ?? null,
    });
  }
  try {
    await api.checklist(emprestimoId, {
      etapa: d.etapa,
      km: d.km,
      nivelCombustivel: d.nivel_combustivel,
      respostas: d.respostas,
      observacoes: d.observacoes || null,
      fotos,
    });
    return { ok: true };
  } catch (erro) {
    if (erro instanceof EmprestimoApiError && erro.status >= 400 && erro.status < 500) {
      if (erro.status === 403) return falha(403, 'Esta tarefa não é sua ou já foi feita.');
      return falha(erro.status, ...(erro.mensagens.length ? erro.mensagens : [erro.message]));
    }
    return falha(502, 'Não foi possível falar com o servidor. Tente de novo.');
  }
}
