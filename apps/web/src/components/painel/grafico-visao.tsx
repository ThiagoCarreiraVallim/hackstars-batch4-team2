import {
  EstadoVazio,
  GraficoArea,
  GraficoBarras,
  GraficoBarrasHorizontais,
  GraficoDonut,
  GraficoLinha,
  type LinkComponent,
} from '@frota/ui';
import type { Visao } from '@/lib/painel/visoes';
import { cn } from '@frota/ui';

const TOM: Record<'critico' | 'ok' | 'neutro', string> = {
  critico: 'text-critico',
  ok: 'text-ok',
  neutro: 'text-muted-foreground',
};

/** Desenha uma visão (gráfico ou mini cards) e os links de drill embaixo. */
export function GraficoVisao({
  visao,
  rotulo,
  Link,
  vazio = 'Sem dados no período escolhido.',
}: {
  visao: Visao;
  /** Nome acessível do gráfico. */
  rotulo: string;
  Link: LinkComponent;
  vazio?: string;
}) {
  if (visao.vazio) return <EstadoVazio titulo={vazio} className="py-6" />;
  const g = visao.grafico;
  return (
    <div className="flex flex-col gap-3">
      {g.tipo === 'cards' && (
        <ul className="grid gap-3 sm:grid-cols-3">
          {g.cards.map((c) => {
            const corpo = (
              <>
                <span className="text-sm text-muted-foreground">{c.rotulo}</span>
                <span className="text-xl font-bold text-ink tabular-nums">{c.valor}</span>
                {c.variacao && (
                  <span className={cn('text-xs font-medium', TOM[c.variacao.tom])}>
                    {c.variacao.texto}
                  </span>
                )}
                {c.detalhe && <span className="text-xs text-muted-foreground">{c.detalhe}</span>}
              </>
            );
            return (
              <li key={c.rotulo}>
                {c.href ? (
                  <Link
                    href={c.href}
                    className="flex min-h-11 flex-col gap-1 rounded-xl border p-3 hover:border-primary"
                  >
                    {corpo}
                  </Link>
                ) : (
                  <div className="flex flex-col gap-1 rounded-xl border p-3">{corpo}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {g.tipo === 'barras' && (
        <GraficoBarras
          dados={g.dados}
          config={g.config}
          rotulo={rotulo}
          chaveX="mes"
          series={g.series}
          empilhado={g.empilhado}
          formato={g.formato}
          mesParcial={g.mesParcial}
        />
      )}
      {g.tipo === 'horizontais' && (
        <GraficoBarrasHorizontais
          dados={g.dados}
          config={g.config}
          rotulo={rotulo}
          chaveCategoria="rotulo"
          series={g.series}
          formato={g.formato}
          larguraRotulo={140}
        />
      )}
      {g.tipo === 'linha' && (
        <GraficoLinha
          dados={g.dados}
          config={g.config}
          rotulo={rotulo}
          chaveX="mes"
          series={g.series}
          formato={g.formato}
        />
      )}
      {g.tipo === 'area' && (
        <GraficoArea
          dados={g.dados}
          config={g.config}
          rotulo={rotulo}
          chaveX="mes"
          series={g.series}
          formato={g.formato}
        />
      )}
      {g.tipo === 'donut' && (
        <GraficoDonut
          dados={g.dados}
          config={g.config}
          rotulo={rotulo}
          chaveNome={g.chaveNome}
          chaveValor={g.chaveValor}
          formato={g.formato}
          rotuloTotal={g.rotuloTotal}
        />
      )}
      {visao.drill && visao.drill.length > 0 && (
        <nav aria-label={`Detalhar: ${rotulo}`} className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted-foreground">Detalhar:</span>
          {visao.drill.map((d) => (
            <Link
              key={d.href}
              href={d.href}
              className="inline-flex min-h-11 items-center rounded-full border px-3 text-xs font-medium hover:border-primary sm:min-h-8"
            >
              {d.rotulo}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
