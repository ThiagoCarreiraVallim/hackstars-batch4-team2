'use server';

// Server Actions da ficha do veículo (F01): vincular condutores, enviar e liberar o CRLV e
// ajustar o intervalo de revisão. A permissão é checada aqui, no servidor, e a API confere de
// novo pelo escopo do token. Entrada validada com zod antes de ir à API (R7).
import { createHash } from 'node:crypto';
import { can, type Scope } from '@frota/auth';
import { z } from 'zod';
import type { EstadoForm } from './estado-form';
import { obterSessao } from './sessao';
import { ApiError } from './veiculos-api/api';
import { obterVeiculosApi } from './veiculos-api/cliente';

const TAMANHO_MAXIMO = 10 * 1024 * 1024;
const TIPOS_CRLV = ['application/pdf', 'image/jpeg', 'image/png'];

async function permitido(escopo: Scope): Promise<boolean> {
  return can(await obterSessao(), escopo);
}

async function revalidar(veiculoId: string) {
  const { revalidatePath } = await import('next/cache');
  revalidatePath(`/veiculos/${veiculoId}`);
  revalidatePath('/veiculos');
}

const semPermissao = (o_que: string): EstadoForm => ({
  ok: false,
  mensagem: `Seu perfil não pode ${o_que}.`,
});

function falha(e: unknown): EstadoForm {
  if (e instanceof ApiError) return { ok: false, mensagem: e.message };
  throw e;
}

const vinculoSchema = z
  .object({
    condutorIds: z.array(z.uuid()).max(20, 'No máximo 20 condutores.'),
    principalId: z.uuid().optional(),
  })
  .refine((v) => !v.principalId || v.condutorIds.includes(v.principalId), {
    message: 'Marque o principal entre os condutores escolhidos.',
    path: ['principalId'],
  });

export async function vincularCondutoresAcao(
  veiculoId: string,
  _anterior: EstadoForm,
  form: FormData,
): Promise<EstadoForm> {
  if (!(await permitido('veiculos:editar'))) return semPermissao('vincular condutores');
  const lido = vinculoSchema.safeParse({
    condutorIds: [...new Set(form.getAll('condutor_ids').map(String))],
    principalId: (form.get('principal_id') as string | null) || undefined,
  });
  if (!lido.success) {
    return { ok: false, mensagem: lido.error.issues[0]?.message ?? 'Dados inválidos.' };
  }
  try {
    await obterVeiculosApi('acao').vincular(
      veiculoId,
      lido.data.condutorIds,
      lido.data.principalId,
    );
  } catch (e) {
    return falha(e);
  }
  await revalidar(veiculoId);
  return { ok: true, mensagem: 'Condutores salvos.' };
}

const crlvSchema = z.object({
  vencimento: z.iso.date('Informe a validade (AAAA-MM-DD).'),
  exercicio: z
    .string()
    .regex(/^\d{4}$/, 'Exercício com 4 dígitos.')
    .optional(),
});

export async function enviarCrlvAcao(
  veiculoId: string,
  _anterior: EstadoForm,
  form: FormData,
): Promise<EstadoForm> {
  if (!(await permitido('documentos:enviar'))) return semPermissao('enviar o CRLV');
  const arquivo = form.get('arquivo');
  if (!(arquivo instanceof Blob) || arquivo.size === 0) {
    return {
      ok: false,
      erros: { arquivo: 'Escolha o arquivo do CRLV.' },
      mensagem: 'Confira os campos.',
    };
  }
  if (!TIPOS_CRLV.includes(arquivo.type)) {
    return {
      ok: false,
      erros: { arquivo: 'Use PDF, JPEG ou PNG.' },
      mensagem: 'Confira os campos.',
    };
  }
  if (arquivo.size > TAMANHO_MAXIMO) {
    return {
      ok: false,
      erros: { arquivo: 'Arquivo acima de 10 MB.' },
      mensagem: 'Confira os campos.',
    };
  }
  const lido = crlvSchema.safeParse({
    vencimento: form.get('vencimento') ?? '',
    exercicio: (form.get('exercicio') as string | null) || undefined,
  });
  if (!lido.success) {
    const erros = Object.fromEntries(lido.error.issues.map((i) => [String(i.path[0]), i.message]));
    return { ok: false, erros, mensagem: 'Confira os campos.' };
  }
  const conteudo = Buffer.from(await arquivo.arrayBuffer());
  const envio = new FormData();
  envio.set('arquivo', new Blob([conteudo], { type: arquivo.type }), 'crlv');
  envio.set('vencimento', lido.data.vencimento);
  if (lido.data.exercicio) envio.set('exercicio', lido.data.exercicio);
  // R5: a API confere o SHA-256 com o arquivo que chegou
  envio.set('sha256', createHash('sha256').update(conteudo).digest('hex'));
  try {
    await obterVeiculosApi('acao').enviarCrlv(veiculoId, envio);
  } catch (e) {
    return falha(e);
  }
  await revalidar(veiculoId);
  return { ok: true, mensagem: 'CRLV enviado. Libere para o condutor quando quiser.' };
}

export async function liberarCrlvAcao(
  veiculoId: string,
  liberado: boolean,
  _anterior: EstadoForm,
  _form: FormData,
): Promise<EstadoForm> {
  if (!(await permitido('veiculos:editar'))) return semPermissao('liberar o CRLV');
  try {
    await obterVeiculosApi('acao').liberarCrlv(veiculoId, liberado);
  } catch (e) {
    return falha(e);
  }
  await revalidar(veiculoId);
  return {
    ok: true,
    mensagem: liberado ? 'CRLV liberado para o condutor.' : 'CRLV revogado para o condutor.',
  };
}

const intervaloSchema = z.coerce
  .number({ message: 'Informe o intervalo em km.' })
  .int('Use um número inteiro de km.')
  .min(1000, 'Mínimo de 1.000 km.')
  .max(100_000, 'Máximo de 100.000 km.');

export async function salvarIntervaloAcao(
  veiculoId: string,
  marca: string,
  modelo: string,
  _anterior: EstadoForm,
  form: FormData,
): Promise<EstadoForm> {
  if (!(await permitido('veiculos:editar'))) return semPermissao('ajustar o intervalo de revisão');
  const lido = intervaloSchema.safeParse(String(form.get('intervalo_km') ?? '').replace(/\D/g, ''));
  if (!lido.success) {
    return {
      ok: false,
      erros: { intervalo_km: lido.error.issues[0]!.message },
      mensagem: 'Confira o intervalo.',
    };
  }
  try {
    await obterVeiculosApi('acao').salvarIntervalo(marca, modelo, lido.data);
  } catch (e) {
    return falha(e);
  }
  await revalidar(veiculoId);
  return { ok: true, mensagem: `Intervalo de ${marca} ${modelo} salvo.` };
}

const motivoRecusaSchema = z
  .string()
  .trim()
  .min(5, 'Escreva o motivo (mínimo de 5 caracteres).')
  .max(500, 'Motivo com no máximo 500 caracteres.');

/** Recusa um checklist já enviado: a semana volta a pendente e o condutor refaz (API confere C4). */
export async function recusarChecklistAcao(
  veiculoId: string,
  checklistId: string,
  _anterior: EstadoForm,
  form: FormData,
): Promise<EstadoForm> {
  if (!(await permitido('checklists:aprovar'))) return semPermissao('recusar checklist');
  const lido = motivoRecusaSchema.safeParse(String(form.get('motivo') ?? ''));
  if (!lido.success) {
    return {
      ok: false,
      erros: { motivo: lido.error.issues[0]!.message },
      mensagem: 'Confira o motivo.',
    };
  }
  if (form.get('confirmar') !== 'sim') {
    return { ok: false, mensagem: 'Confirme que o condutor terá de refazer o checklist.' };
  }
  try {
    await obterVeiculosApi('acao').recusarChecklist(checklistId, lido.data);
  } catch (e) {
    return falha(e);
  }
  await revalidar(veiculoId);
  return { ok: true, mensagem: 'Checklist recusado. O condutor foi avisado para fazer um novo.' };
}
