import type { ArtefatoDe } from '@frota/domain';
import { ChartCard, GraficoBarras, GraficoBarrasHorizontais } from '@frota/ui';
import { barrasDeitadas, dadosDasBarras } from '@/lib/assistente/graficos';
import { RodapeArtefato, TabelaAlternativa, type PropsArtefato } from './moldura';

/** `bars` → barras (deitadas quando há muitas categorias), com a tabela alternativa. */
export function ArtefatoBars({
  artefato: a,
  recorte,
  destino,
  acoes,
}: PropsArtefato<ArtefatoDe<'bars'>>) {
  const d = dadosDasBarras(a);
  const deitadas = barrasDeitadas(d.linhas);
  const nota = [
    a.note,
    d.cortadas ? `O gráfico mostra ${d.linhas.length}; a tabela tem todas.` : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <ChartCard
      titulo={a.title}
      descricao={a.subtitle}
      rodape={
        <RodapeArtefato
          recorte={recorte}
          destino={destino}
          acoes={acoes}
          nota={nota || undefined}
        />
      }
    >
      {d.linhas.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Nada no período.</p>
      ) : deitadas ? (
        <GraficoBarrasHorizontais
          dados={d.linhas}
          config={d.config}
          rotulo={a.title}
          formato={d.formato}
          chaveCategoria="categoria"
          series={d.series}
          altura={Math.max(160, d.linhas.length * 36)}
          larguraRotulo={120}
        />
      ) : (
        <GraficoBarras
          dados={d.linhas}
          config={d.config}
          rotulo={a.title}
          formato={d.formato}
          chaveX="categoria"
          series={d.series}
        />
      )}
      {d.tabela.linhas.length > 0 && (
        <TabelaAlternativa legenda={a.title} colunas={d.tabela.colunas} linhas={d.tabela.linhas} />
      )}
    </ChartCard>
  );
}
