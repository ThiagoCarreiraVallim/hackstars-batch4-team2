// Estados da tela de chamados sem dados: sem permissão e carregando (loading.tsx).
import { Card, CardContent, CardHeader, EstadoVazio, Skeleton } from '@frota/ui';
import { COLUNAS_KANBAN } from '@/lib/chamados-api/kanban';

export function ChamadosSemPermissao() {
  return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não atende chamados." />;
}

export function KanbanCarregando() {
  return (
    <div role="status" aria-label="Carregando chamados" className="grid gap-4 md:grid-cols-3">
      {COLUNAS_KANBAN.map((col, i) => (
        <Card key={col.etapa} className={i === 0 ? 'gap-3 py-4' : 'hidden gap-3 py-4 md:flex'}>
          <CardHeader className="flex items-center justify-between px-4">
            <span className="font-semibold text-ink">{col.titulo}</span>
            <Skeleton className="h-5 w-8 rounded-full" />
          </CardHeader>
          <CardContent className="flex flex-col gap-3 px-3">
            {[0, 1, 2].map((n) => (
              <Skeleton key={n} className="h-36 w-full rounded-xl" />
            ))}
          </CardContent>
        </Card>
      ))}
      <span className="sr-only">Carregando chamados…</span>
    </div>
  );
}
