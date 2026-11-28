import { signIn } from '@logto/next/server-actions';
import { getLogtoConfig } from '@/lib/logto';

// Route handler (não página): signIn grava o cookie da sessão de login e redireciona.
export async function GET() {
  await signIn(getLogtoConfig());
}
