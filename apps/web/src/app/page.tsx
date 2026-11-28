import { redirect } from 'next/navigation';
import { inicioPorSessao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  redirect(inicioPorSessao(await obterSessao()));
}
