import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { TelaEntrar } from '@/components/acesso/tela-entrar';
import { destinoEntrar } from '@/lib/acesso/entrar';
import { demoAcessoRapidoAtivo } from '@/lib/demo';
import { logtoConfigOuNull } from '@/lib/logto';
import { obterSessao, sessaoSimuladaAtiva } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Entrar' };
export const dynamic = 'force-dynamic';

export default async function EntrarPage() {
  const simulada = sessaoSimuladaAtiva();
  const logtoConfigurado = logtoConfigOuNull() !== null;
  const logado = !simulada && logtoConfigurado && (await obterSessao()) !== null;
  const destino = destinoEntrar({ simulada, logtoConfigurado, logado });
  if (destino) redirect(destino);
  return <TelaEntrar contasTeste={demoAcessoRapidoAtivo()} />;
}
