'use server';

// Troca do papel da SESSÃO SIMULADA (só fora de produção). Serve para testar a navegação e a
// checagem de permissão no servidor sem Logto.
import { isRole } from '@frota/auth';
import { COOKIE_PAPEL_DEMO, sessaoSimuladaAtiva } from './sessao';

export async function trocarPapelDemo(form: FormData): Promise<void> {
  if (!sessaoSimuladaAtiva()) return;
  const papel = String(form.get('papel') ?? '');
  if (!isRole(papel)) return;
  const { cookies } = await import('next/headers');
  (await cookies()).set(COOKIE_PAPEL_DEMO, papel, { httpOnly: true, sameSite: 'lax', path: '/' });
  const { redirect } = await import('next/navigation');
  redirect(papel === 'condutor' ? '/campo' : String(form.get('voltar') || '/painel'));
}
