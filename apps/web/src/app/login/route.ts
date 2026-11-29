import { signIn } from '@logto/next/server-actions';
import { redirect } from 'next/navigation';
import { opcoesSignIn } from '@/lib/acesso/entrar';
import { CONTA_PATH, logtoConfigOuNull } from '@/lib/logto';

// Route handler (não página): signIn grava o cookie da sessão de login e redireciona.
// Sem Logto configurado (ex.: primeiro deploy, antes do bootstrap) manda para /conta, que
// explica o que falta, em vez de um 500. `?hint=p_<id>` (vindo do /entrar) abre o Logto na
// tela de senha com o código de acesso preenchido; outro valor é ignorado.
export async function GET(request: Request) {
  const config = logtoConfigOuNull();
  if (!config) redirect(CONTA_PATH);
  const opcoes = opcoesSignIn(new URL(request.url).searchParams.get('hint'), config.baseUrl);
  await (opcoes ? signIn(config, opcoes) : signIn(config));
}
