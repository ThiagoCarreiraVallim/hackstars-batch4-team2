'use server';

// Server Action do cadastro manual de OS. A permissão é checada aqui, no servidor (esconder o
// formulário não basta), e de novo na API (`manutencoes:editar` + área do gestor, C4).
import { can } from '@frota/auth';
import type { EstadoForm } from '../estado-form';
import { formatarPlaca } from '../formatar';
import { obterSessao } from '../sessao';
import { obterOperacaoApi } from './cliente';
import { cadastrarOs } from './ordens-servico';

const campos = (form: FormData): Record<string, string> =>
  Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === 'string'),
  );

export async function acaoCadastrarOs(_: EstadoForm, form: FormData): Promise<EstadoForm> {
  if (!can(await obterSessao(), 'manutencoes:editar')) {
    return { ok: false, mensagem: 'Seu perfil não pode fazer este cadastro.' };
  }
  const r = await cadastrarOs(obterOperacaoApi('acao'), campos(form));
  if (!r.ok) {
    return { ok: false, mensagem: r.mensagem ?? 'Confira os campos marcados.', erros: r.erros };
  }
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/chamados');
  const placa = r.os.placa ? ` para ${formatarPlaca(r.os.placa)}` : '';
  return { ok: true, mensagem: `OS ${r.os.codigo} cadastrada${placa}.` };
}
