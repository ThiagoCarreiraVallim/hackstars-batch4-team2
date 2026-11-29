import { KpiCard, cn, type LinkComponent } from '@frota/ui';
import { formatarPercentual } from '@/lib/formatar';
import type { EloCadeia, Kpi } from '@/lib/painel/kpis';
import type { Indicador } from '@/lib/painel/visoes';

/**
 * Cadeia "Gasto total = Combustível + Manutenção + Locação" (como `chain`): valor compacto,
 * variação sobre o período anterior e % do total. Clicar abre o detalhe do indicador.
 */
export function CadeiaGastos({
  elos,
  destaque,
  href,
  Link,
}: {
  elos: EloCadeia[];
  destaque?: Indicador;
  href: (indicador: Indicador) => string;
  Link: LinkComponent;
}) {
  return (
    <section
      aria-label="Gasto total = Combustível + Manutenção + Locação"
      className="grid items-stretch gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr]"
    >
      {elos.map((e, i) => (
        <div key={e.id} className="contents">
          {i > 0 && (
            <span
              aria-hidden="true"
              className="hidden self-center text-2xl font-bold text-muted-foreground xl:block"
            >
              {i === 1 ? '=' : '+'}
            </span>
          )}
          <Link
            href={href(e.id)}
            aria-current={destaque === e.id ? 'page' : undefined}
            className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <KpiCard
              rotulo={e.rotulo}
              valor={e.valorTexto}
              delta={e.variacao.delta ?? undefined}
              destaque={e.variacao.delta ? undefined : e.variacao.texto}
              rodape={
                e.id === 'total'
                  ? 'vs. período anterior'
                  : `${formatarPercentual(e.pctTotal)} do total`
              }
              className={cn(
                'h-full hover:border-primary',
                destaque === e.id && 'border-2 border-primary',
              )}
            />
          </Link>
        </div>
      ))}
    </section>
  );
}

/** Linha de KPIs simples (resumo, bloqueios). */
export function LinhaKpis({ kpis, rotulo }: { kpis: Kpi[]; rotulo: string }) {
  return (
    <section
      aria-label={rotulo}
      className={cn(
        'grid gap-4 sm:grid-cols-2',
        kpis.length === 3 ? 'xl:grid-cols-3' : 'xl:grid-cols-4',
      )}
    >
      {kpis.map((k) => (
        <KpiCard
          key={k.id}
          rotulo={k.rotulo}
          valor={k.valor}
          destaque={k.detalhe}
          tom={k.tom === 'critico' ? 'critico' : k.tom === 'ok' ? 'sucesso' : 'neutro'}
        />
      ))}
    </section>
  );
}
