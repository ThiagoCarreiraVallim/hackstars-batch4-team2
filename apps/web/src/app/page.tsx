import { redirect } from 'next/navigation';
import { obterAcessosApi } from '@/lib/acesso/cliente';
import { destinoInicial } from '@/lib/acesso/entrar';
import { inicioPorSessao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const sessao = await obterSessao();
  redirect(
    await destinoInicial(
      sessao,
      () => obterAcessosApi('pagina').me(),
      () => inicioPorSessao(sessao),
    ),
  );
}
