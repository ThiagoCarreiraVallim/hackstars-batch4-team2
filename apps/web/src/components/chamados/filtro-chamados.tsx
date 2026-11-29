'use client';

// Filtro de filial e departamento do kanban (só gestão de frota). Grava a escolha em
// searchParams (`filial`, `departamento`) e zera o "ver mais" dos resolvidos.
import { FILTRO_TODOS, FiltroBar, type ChaveFiltro } from '@frota/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTransition, type ReactNode } from 'react';

type Opcao = { valor: string; rotulo: string };

export interface FiltroChamadosProps {
  filiais: Opcao[];
  departamentos: Opcao[];
  filial?: string;
  departamento?: string;
  acoes?: ReactNode;
}

/** Query nova a partir da atual, trocando um filtro (`FILTRO_TODOS` remove). */
export function queryComFiltro(atual: string, chave: string, valor: string): string {
  const q = new URLSearchParams(atual);
  if (!valor || valor === FILTRO_TODOS) q.delete(chave);
  else q.set(chave, valor);
  q.delete('mais');
  return q.toString();
}

export function FiltroChamados({
  filiais,
  departamentos,
  filial,
  departamento,
  acoes,
}: FiltroChamadosProps) {
  const router = useRouter();
  const caminho = usePathname();
  const busca = useSearchParams();
  const [, iniciar] = useTransition();

  const mudar = (chave: ChaveFiltro, valor: string) => {
    const q = queryComFiltro(busca.toString(), chave, valor);
    iniciar(() => router.replace(q ? `${caminho}?${q}` : caminho, { scroll: false }));
  };

  return (
    <FiltroBar
      comPeriodo={false}
      filtros={[
        { chave: 'filial', rotulo: 'Filial', opcoes: filiais, valor: filial },
        {
          chave: 'departamento',
          rotulo: 'Departamento',
          opcoes: departamentos,
          valor: departamento,
          rotuloTodos: 'Todos',
        },
      ]}
      onFiltroChange={mudar}
      acoes={acoes}
    />
  );
}
