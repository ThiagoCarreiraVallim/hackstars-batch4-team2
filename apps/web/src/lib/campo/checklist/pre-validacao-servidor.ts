// Pré-validação no servidor do Next (#86): confere a permissão e o arquivo e repassa para
// POST /checklists/fotos/pre-validacao da API. Erro da IA nunca trava o condutor.
import { can, type AuthUser } from '@frota/auth';
import { z } from 'zod';
import { ApiError } from '../../usuarios/api';
import type { ChecklistCampoApi } from './api';
import { TEXTO_SEM_ANALISE, indefinida, type RespostaPreValidacao } from './pre-validacao';

export const MIMES_PRE_VALIDACAO = ['image/jpeg', 'image/png'] as const;
export const TAMANHO_MAXIMO_PRE_VALIDACAO = 5 * 1024 * 1024;

const camposSchema = z.object({
  foto_exigida_id: z.uuid().optional().catch(undefined),
  posicao: z
    .string()
    .regex(/^[a-z0-9_]{1,50}$/)
    .optional(),
  veiculo_id: z.uuid().optional().catch(undefined),
});

const texto = (v: FormDataEntryValue | null) => (typeof v === 'string' && v ? v : undefined);

/** Route Handler POST /campo/checklist/pre-validar. Erro da IA nunca trava o condutor. */
export async function processarPreValidacao(
  form: FormData,
  deps: { sessao: AuthUser | null; api: Pick<ChecklistCampoApi, 'preValidarFoto'> },
): Promise<RespostaPreValidacao> {
  if (!can(deps.sessao, 'checklists:criar'))
    return { ok: false, status: 403, mensagem: 'Seu perfil não pode fazer checklist.' };
  const campos = camposSchema.safeParse({
    foto_exigida_id: texto(form.get('foto_exigida_id')),
    posicao: texto(form.get('posicao')),
    veiculo_id: texto(form.get('veiculo_id')),
  });
  const arquivo = form.get('arquivo');
  if (
    !campos.success ||
    (!campos.data.foto_exigida_id && !campos.data.posicao) ||
    !arquivo ||
    typeof arquivo === 'string'
  )
    return { ok: false, status: 400, mensagem: 'Envio inválido.' };
  if (
    !(MIMES_PRE_VALIDACAO as readonly string[]).includes(arquivo.type) ||
    arquivo.size > TAMANHO_MAXIMO_PRE_VALIDACAO
  )
    return { ok: true, resultado: indefinida(TEXTO_SEM_ANALISE) };

  const saida = new FormData();
  saida.set('arquivo', arquivo, 'foto.jpg');
  for (const [k, v] of Object.entries(campos.data)) if (v) saida.set(k, v);
  try {
    return { ok: true, resultado: await deps.api.preValidarFoto(saida) };
  } catch (e) {
    // 429 traz a mensagem da API ("Espere um minuto"); o resto segue sem análise
    const motivo = e instanceof ApiError && e.status === 429 ? e.message : TEXTO_SEM_ANALISE;
    return { ok: true, resultado: indefinida(motivo) };
  }
}
