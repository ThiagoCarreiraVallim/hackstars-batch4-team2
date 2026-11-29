// Lista de dashboards (#107): os próprios e os compartilhados com o papel da pessoa.
import {
  Badge,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  buttonVariants,
  cn,
} from '@frota/ui';
import { LayoutDashboardIcon, SparklesIcon } from 'lucide-react';
import Link from 'next/link';
import type { DashboardResumo } from '@/lib/dashboards/api';

const DATA = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'America/Cuiaba',
});

export function descricaoDoDashboard(d: DashboardResumo): string {
  const widgets = d.totalWidgets === 1 ? '1 widget' : `${d.totalWidgets} widgets`;
  return `${widgets} · alterado em ${DATA.format(new Date(d.atualizadoEm))}`;
}

export function ListaDashboards({
  dashboards,
  erro,
}: {
  dashboards: DashboardResumo[];
  erro: string | null;
}) {
  if (erro) {
    return (
      <p role="alert" className="rounded-lg bg-critico-suave px-4 py-3 text-sm text-critico">
        {erro}
      </p>
    );
  }
  if (!dashboards.length) {
    return (
      <EstadoVazio
        icone={<LayoutDashboardIcon />}
        titulo="Nenhum dashboard ainda"
        descricao="Crie um acima, use “Fixar no painel” num cartão do assistente ou peça “monta um dashboard de gasto por unidade e bloqueios”."
        acao={
          <Link href="/assistente" className={cn(buttonVariants(), 'h-11')}>
            <SparklesIcon aria-hidden="true" />
            Abrir o assistente
          </Link>
        }
      />
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {dashboards.map((d) => (
        <li key={d.id}>
          <Link
            href={`/dashboards/${d.id}`}
            className="block rounded-xl outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
          >
            <Card className="h-full min-h-11 transition-colors hover:bg-muted/50">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2 text-base font-semibold text-ink">
                  <span className="min-w-0 truncate">{d.nome}</span>
                  {!d.proprio && <Badge variant="info">Compartilhado com você</Badge>}
                </CardTitle>
                <CardDescription className="tabular-nums">
                  {descricaoDoDashboard(d)}
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  );
}
