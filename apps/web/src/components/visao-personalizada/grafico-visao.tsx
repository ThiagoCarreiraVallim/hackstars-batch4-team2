'use client';

// Gráfico da visão personalizada sobre os wrappers do ChartContainer (@frota/ui).
import {
  GraficoBarras,
  GraficoBarrasHorizontais,
  GraficoDonut,
  GraficoLinha,
  type FormatoValor,
} from '@frota/ui';
import { formatarFracao } from '@/lib/visao-personalizada/formato';
import type { DadosGrafico } from '@/lib/visao-personalizada/graficos';

export interface GraficoVisaoProps {
  grafico: DadosGrafico;
  formato: FormatoValor;
  /** Nome acessível do gráfico. */
  rotulo: string;
  /** Formata o valor da legenda da pizza. */
  formatarValor: (v: number) => string;
}

export function GraficoVisao({ grafico: g, formato, rotulo, formatarValor }: GraficoVisaoProps) {
  if (g.tipo === 'nenhum') return null;
  if (g.tipo === 'aviso') {
    return (
      <p
        role="note"
        className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground"
      >
        {g.mensagem}
      </p>
    );
  }
  return (
    <figure className="flex flex-col gap-2">
      {g.tipo === 'barras' && (
        <GraficoBarras
          dados={g.dados}
          config={g.config}
          series={g.series}
          chaveX="rotulo"
          rotulo={rotulo}
          formato={formato}
          altura={300}
        />
      )}
      {g.tipo === 'linha' && (
        <GraficoLinha
          dados={g.dados}
          config={g.config}
          series={g.series}
          chaveX="rotulo"
          rotulo={rotulo}
          formato={formato}
          altura={300}
        />
      )}
      {g.tipo === 'horizontais' && (
        <GraficoBarrasHorizontais
          dados={g.dados}
          config={g.config}
          series={['s0']}
          chaveCategoria="rotulo"
          rotulo={rotulo}
          formato={formato}
          larguraRotulo={140}
        />
      )}
      {g.tipo === 'pizza' && (
        <div className="grid items-center gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <GraficoDonut
            dados={g.dados}
            config={g.config}
            chaveNome="fatia"
            chaveValor="valor"
            rotulo={rotulo}
            formato={formato}
            legenda={false}
            total={g.total}
            altura={260}
          />
          <ul aria-label="Legenda" className="flex flex-col gap-1.5 text-sm">
            {g.legenda.map((f) => (
              <li key={f.chave} className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-sm"
                  style={{ background: f.cor }}
                />
                <span className="min-w-0 flex-1 truncate">{f.rotulo}</span>
                <span className="tabular-nums">{formatarValor(f.valor)}</span>
                <span className="w-12 text-right text-muted-foreground tabular-nums">
                  {formatarFracao(f.valor, g.total)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {g.tipo === 'separados' && (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {g.graficos.map((p) => (
            <li key={p.titulo} className="flex flex-col gap-1 rounded-xl border p-3">
              <h3 className="truncate text-sm font-semibold text-ink">{p.titulo}</h3>
              <GraficoBarras
                dados={p.dados}
                config={p.config}
                series={Object.keys(p.config)}
                chaveX="rotulo"
                rotulo={`${rotulo}: ${p.titulo}`}
                formato={formato}
                legenda={false}
                altura={160}
              />
            </li>
          ))}
        </ul>
      )}
      {g.nota && <figcaption className="text-xs text-muted-foreground">{g.nota}</figcaption>}
    </figure>
  );
}
