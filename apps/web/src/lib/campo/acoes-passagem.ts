'use server';

// Server Action do "peguei / devolvi / passar". O condutor e o veículo saem do contexto da
// sessão (GET /me + cookie validado), nunca do formulário; a API confere área, posse e CNH.
import { can } from '@frota/auth';
import { obterSessao } from '../sessao';
import { obterCampoApi } from './api';
import { COOKIE_VEICULO_CAMPO, carregarContextoCampo } from './contexto';
import { carregarPassagem, registrarPassagem, type ResultadoPassagem } from './passagem';

const campos = (form: FormData): Record<string, string> =>
  Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === 'string'),
  );

export async function acaoPassagem(
  _: ResultadoPassagem,
  form: FormData,
): Promise<ResultadoPassagem> {
  if (!can(await obterSessao(), 'checklists:criar')) {
    return { ok: false, mensagem: 'Seu perfil não pode registrar isto.' };
  }
  const { cookies } = await import('next/headers');
  const api = obterCampoApi('acao');
  const ctx = await carregarContextoCampo({
    api,
    veiculoCookie: (await cookies()).get(COOKIE_VEICULO_CAMPO)?.value,
  });
  if (ctx.tipo !== 'ok' || !ctx.veiculoAtual) {
    return { ok: false, mensagem: 'Não foi possível confirmar seu veículo. Recarregue a página.' };
  }
  const carga = await carregarPassagem(api, {
    condutorId: ctx.condutorId,
    veiculo: ctx.veiculoAtual,
  });
  if (!carga.ok) return { ok: false, mensagem: carga.mensagem };
  const r = await registrarPassagem(
    api,
    {
      condutorId: ctx.condutorId,
      veiculo: ctx.veiculoAtual,
      candidatos: carga.dados.candidatos,
    },
    campos(form),
  );
  if (r.ok) {
    const { revalidatePath } = await import('next/cache');
    revalidatePath('/campo', 'layout');
  }
  return r;
}
