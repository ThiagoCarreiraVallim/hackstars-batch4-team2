import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { obterAcessosApi } from '@/lib/acesso/cliente';
import { destinoInicial } from '@/lib/acesso/entrar';
import { COOKIE_TROCA_TESTE, destinoTrocaTeste } from '@/lib/demo';
import { inicioPorSessao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const sessao = await obterSessao();
  // Volta do logout da troca de usuário de teste (#71): segue para o Logto com a conta nova.
  const troca = destinoTrocaTeste(
    sessao !== null,
    (await cookies()).get(COOKIE_TROCA_TESTE)?.value,
  );
  if (troca) redirect(troca);
  redirect(
    await destinoInicial(
      sessao,
      () => obterAcessosApi('pagina').me(),
      () => inicioPorSessao(sessao),
    ),
  );
}
