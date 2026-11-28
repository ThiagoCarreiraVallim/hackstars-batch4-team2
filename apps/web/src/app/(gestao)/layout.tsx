import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { ShellGestao } from '@/components/shells';
import { TopoGestao } from '@/components/topo-gestao';
import { listarFiliais } from '@/lib/dados';
import { menuGestao } from '@/lib/navegacao';
import { obterSessao } from '@/lib/sessao';

export const dynamic = 'force-dynamic';

export default async function GestaoLayout({ children }: { children: ReactNode }) {
  const sessao = await obterSessao();
  if (!sessao) redirect('/conta');
  const filiais = await listarFiliais();
  return (
    <ShellGestao
      nav={menuGestao(sessao)}
      topo={<TopoGestao sessao={sessao} filiais={filiais.length} />}
    >
      {children}
    </ShellGestao>
  );
}
