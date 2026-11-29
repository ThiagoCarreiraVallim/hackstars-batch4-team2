'use server';

// "Sair" do rodapé da sidebar. Na sessão simulada só limpa o papel de demo e volta ao início;
// com Logto, encerra a sessão lá.
import { COOKIE_PAPEL_DEMO, sessaoSimuladaAtiva } from './sessao';

export async function sair(): Promise<void> {
  if (sessaoSimuladaAtiva()) {
    const { cookies } = await import('next/headers');
    (await cookies()).delete(COOKIE_PAPEL_DEMO);
    const { redirect } = await import('next/navigation');
    redirect('/');
    return;
  }
  const { getLogtoConfig } = await import('./logto');
  const { signOut } = await import('@logto/next/server-actions');
  const config = getLogtoConfig();
  await signOut(config, config.baseUrl);
}
