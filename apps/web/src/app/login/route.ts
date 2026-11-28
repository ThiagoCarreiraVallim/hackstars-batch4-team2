import { signIn } from '@logto/next/server-actions';
import { redirect } from 'next/navigation';
import { CONTA_PATH, logtoConfigOuNull } from '@/lib/logto';

// Route handler (não página): signIn grava o cookie da sessão de login e redireciona.
// Sem Logto configurado (ex.: primeiro deploy, antes do bootstrap) manda para /conta, que
// explica o que falta, em vez de um 500.
export async function GET() {
  const config = logtoConfigOuNull();
  if (!config) redirect(CONTA_PATH);
  await signIn(config);
}
