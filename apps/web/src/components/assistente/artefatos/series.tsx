import type { ArtefatoDe } from '@frota/domain';
import { ChartCard, GraficoLinha } from '@frota/ui';
import { dadosDaSerie } from '@/lib/assistente/graficos';
import { RodapeArtefato, TabelaAlternativa, type PropsArtefato } from './moldura';

/** `series` → linha mês a mês, com a tabela alternativa. */
export function ArtefatoSeries({
  artefato: a,
  recorte,
  destino,
  acoes,
}: PropsArtefato<ArtefatoDe<'series'>>) {
  const d = dadosDaSerie(a);
  const nota = [
    a.note,
    d.cortadas ? `O gráfico mostra os ${d.linhas.length} pontos mais recentes.` : null,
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
      ) : (
        <GraficoLinha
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
