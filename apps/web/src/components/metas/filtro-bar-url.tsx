'use client';
// FiltroBar de @frota/ui ligado aos searchParams: cada mudança troca a URL (a página, Server
// Component, busca de novo com os filtros).
import { FILTRO_TODOS, FiltroBar, type FiltroSelect, type PeriodoFiltro } from '@frota/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

export interface FiltroBarUrlProps {
  periodo: PeriodoFiltro;
  filtros: FiltroSelect[];
  comPeriodo?: boolean;
}

/** Nova query: aplica a mudança, tira "todas" e o detalhe de mês ao trocar de período. */
export function novaConsulta(atual: string, chave: string, valor: string): string {
  const q = new URLSearchParams(atual);
  if (!valor || valor === FILTRO_TODOS) q.delete(chave);
  else q.set(chave, valor);
  if (chave === 'periodo') q.delete('mes');
  // trocar a empresa pode deixar a filial escolhida fora dela
  if (chave === 'empresa' || chave === 'cidade') q.delete('filial');
  return q.toString();
}

export function FiltroBarUrl({ periodo, filtros, comPeriodo = true }: FiltroBarUrlProps) {
  const router = useRouter();
  const caminho = usePathname();
  const busca = useSearchParams();
  const ir = (chave: string, valor: string) => {
    const q = novaConsulta(busca.toString(), chave, valor);
    router.push(q ? `${caminho}?${q}` : caminho, { scroll: false });
  };
  return (
    <FiltroBar
      periodo={periodo}
      comPeriodo={comPeriodo}
      onPeriodoChange={(p) => ir('periodo', p)}
      filtros={filtros}
      onFiltroChange={(chave, valor) => ir(chave, valor)}
    />
  );
}
