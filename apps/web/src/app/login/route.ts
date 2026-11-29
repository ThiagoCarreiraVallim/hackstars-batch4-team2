import { signIn } from '@logto/next/server-actions';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { opcoesSignIn } from '@/lib/acesso/entrar';
import { COOKIE_TROCA_TESTE, demoAcessoRapidoAtivo, hintTeste } from '@/lib/demo';
import { CONTA_PATH, logtoConfigOuNull } from '@/lib/logto';

// Route handler (não página): signIn grava o cookie da sessão de login e redireciona.
// Sem Logto configurado (ex.: primeiro deploy, antes do bootstrap) manda para /conta, que
// explica o que falta, em vez de um 500. `?hint=p_<id>` (vindo do /entrar) abre o Logto na
// tela de senha com o código de acesso preenchido. No modo demonstração (#71) vale também
// `demo_<papel>`, pela query ou pela troca de usuário de teste pendente no cookie.
export async function GET(request: Request) {
  const config = logtoConfigOuNull();
  if (!config) redirect(CONTA_PATH);
  const jar = await cookies();
  const troca = jar.get(COOKIE_TROCA_TESTE)?.value;
  if (troca) jar.delete(COOKIE_TROCA_TESTE);
  const query = new URL(request.url).searchParams.get('hint');
  const opcoes = opcoesSignIn(
    hintTeste(query, troca) ?? query,
    config.baseUrl,
    demoAcessoRapidoAtivo(),
  );
  await (opcoes ? signIn(config, opcoes) : signIn(config));
}
