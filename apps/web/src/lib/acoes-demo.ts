'use server';

// Troca do papel da SESSÃO SIMULADA (só fora de produção). Serve para testar a navegação e a
// checagem de permissão no servidor sem Logto.
// Troca do USUÁRIO DE TESTE (modo demonstração, #71): quem entrou no Logto como `demo_*` sai e
// volta ao Logto com outra conta de teste preenchida.
import { isRole } from '@frota/auth';
import { COOKIE_TROCA_TESTE, TROCA_TESTE_MAX_AGE, ehUsuarioTeste, mostrarTrocaTeste } from './demo';
import { COOKIE_PAPEL_DEMO, obterSessao, sessaoSimuladaAtiva } from './sessao';

export async function trocarPapelDemo(form: FormData): Promise<void> {
  if (!sessaoSimuladaAtiva()) return;
  const papel = String(form.get('papel') ?? '');
  if (!isRole(papel)) return;
  const { cookies } = await import('next/headers');
  (await cookies()).set(COOKIE_PAPEL_DEMO, papel, { httpOnly: true, sameSite: 'lax', path: '/' });
  const { redirect } = await import('next/navigation');
  redirect(papel === 'condutor' ? '/campo' : String(form.get('voltar') || '/painel'));
}

/**
 * Guarda a conta escolhida num cookie curto e encerra a sessão no Logto. O Logto devolve à
 * raiz (único endereço de logout registrado), que segue para o /login com essa conta.
 * Só com o modo ligado, sessão `demo_*` e destino `demo_<papel>`; senão não faz nada.
 */
export async function trocarUsuarioTeste(form: FormData): Promise<void> {
  const usuario = String(form.get('usuario') ?? '');
  if (!ehUsuarioTeste(usuario)) return;
  if (!mostrarTrocaTeste(await obterSessao())) return;
  const { getLogtoConfig } = await import('./logto');
  const config = getLogtoConfig();
  const { cookies } = await import('next/headers');
  (await cookies()).set(COOKIE_TROCA_TESTE, usuario, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: TROCA_TESTE_MAX_AGE,
    secure: config.cookieSecure,
  });
  const { signOut } = await import('@logto/next/server-actions');
  await signOut(config, config.baseUrl);
}
