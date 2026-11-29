'use client';
// Gráfico de um `bars` ou `series` (#134), no cartão do assistente e no widget do dashboard.
// O tipo vem de `visualEfetivo`: o pedido pelo agente (`visual` do artefato) ou pela pessoa no
// seletor, quando cabe nos dados; senão, o padrão (barras, barras deitadas ou linha). Trocar o
// tipo só redesenha os mesmos números: nada de consulta nova. A tabela alternativa fica sempre.
import {
  ROTULO_OUTROS,
  ROTULO_VISUAL,
  visuaisPermitidos,
  visualEfetivo,
  type ArtefatoGrafico,
  type VisualGrafico,
} from '@frota/domain';
import {
  ChartCard,
  GraficoArea,
  GraficoBarras,
  GraficoBarrasHorizontais,
  GraficoDonut,
  GraficoLinha,
  GraficoPizza,
  GraficoRadar,
  GraficoRadial,
  ToggleGroup,
  ToggleGroupItem,
} from '@frota/ui';
import {
  ChartAreaIcon,
  ChartBarIcon,
  ChartColumnIcon,
  ChartColumnStackedIcon,
  ChartLineIcon,
  ChartPieIcon,
  ChartSplineIcon,
  CircleGaugeIcon,
  DonutIcon,
  RadarIcon,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import {
  dadosDasBarras,
  dadosDasFatias,
  dadosDaSerie,
  type DadosGrafico,
} from '@/lib/assistente/graficos';
import { RodapeArtefato, TabelaAlternativa, type PropsArtefato } from './moldura';

export const ICONE_VISUAL: Record<VisualGrafico, LucideIcon> = {
  barras: ChartColumnIcon,
  barras_horizontais: ChartBarIcon,
  barras_empilhadas: ChartColumnStackedIcon,
  linha: ChartLineIcon,
  area: ChartAreaIcon,
  area_empilhada: ChartSplineIcon,
  pizza: ChartPieIcon,
  donut: DonutIcon,
  radar: RadarIcon,
  radial: CircleGaugeIcon,
};

/** Seletor compacto de tipo (só os que cabem nos dados), alvo de toque de 44 px. */
export function SeletorVisual({
  permitidos,
  valor,
  onChange,
  desligado,
}: {
  permitidos: readonly VisualGrafico[];
  valor: VisualGrafico;
  onChange: (v: VisualGrafico) => void;
  desligado?: boolean;
}) {
  if (permitidos.length < 2) return null;
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      spacing={1}
      value={valor}
      disabled={desligado}
      aria-label="Tipo de gráfico"
      className="flex-wrap justify-end"
      onValueChange={(v) => {
        // clicar no tipo já escolhido não desmarca
        if (v) onChange(v as VisualGrafico);
      }}
    >
      {permitidos.map((v) => {
        const Icone = ICONE_VISUAL[v];
        return (
          <ToggleGroupItem
            key={v}
            value={v}
            aria-label={ROTULO_VISUAL[v]}
            title={ROTULO_VISUAL[v]}
            className="size-11 px-0 sm:size-9"
          >
            <Icone aria-hidden="true" />
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

const CIRCULARES: readonly VisualGrafico[] = ['pizza', 'donut', 'radial'];

/** O componente do @frota/ui para o tipo, com os dados já montados. */
function Desenho({ a, visual, d }: { a: ArtefatoGrafico; visual: VisualGrafico; d: DadosGrafico }) {
  const comum = { dados: d.linhas, config: d.config, rotulo: a.title, formato: d.formato };
  if (a.kind === 'bars' && CIRCULARES.includes(visual)) {
    const f = dadosDasFatias(a);
    const fatias = { dados: f.dados, config: f.config, rotulo: a.title, formato: f.formato };
    if (visual === 'radial') {
      return <GraficoRadial {...fatias} chaveNome="nome" chaveValor="valor" maximo={f.maximo} />;
    }
    if (visual === 'pizza') return <GraficoPizza {...fatias} chaveNome="nome" chaveValor="valor" />;
    return <GraficoDonut {...fatias} chaveNome="nome" chaveValor="valor" />;
  }
  switch (visual) {
    case 'barras_horizontais':
      return (
        <GraficoBarrasHorizontais
          {...comum}
          chaveCategoria="categoria"
          series={d.series}
          altura={Math.max(160, d.linhas.length * 36)}
          larguraRotulo={120}
        />
      );
    case 'barras_empilhadas':
      return <GraficoBarras {...comum} chaveX="categoria" series={d.series} empilhado />;
    case 'linha':
      return <GraficoLinha {...comum} chaveX="categoria" series={d.series} />;
    case 'area':
    case 'area_empilhada':
      return (
        <GraficoArea
          {...comum}
          chaveX="categoria"
          series={d.series}
          empilhado={visual === 'area_empilhada'}
        />
      );
    case 'radar':
      return <GraficoRadar {...comum} chaveCategoria="categoria" series={d.series} />;
    default:
      return <GraficoBarras {...comum} chaveX="categoria" series={d.series} />;
  }
}

/** Aviso do rodapé: o que ficou fora do gráfico (a tabela tem tudo). */
export function notaDoGrafico(a: ArtefatoGrafico, visual: VisualGrafico, d: DadosGrafico) {
  if (a.kind === 'bars' && (visual === 'pizza' || visual === 'donut')) {
    const outros = dadosDasFatias(a).outros;
    return outros ? `“${ROTULO_OUTROS}” soma ${outros} categorias; a tabela tem todas.` : null;
  }
  if (!d.cortadas) return null;
  return a.kind === 'bars'
    ? `O gráfico mostra ${d.linhas.length}; a tabela tem todas.`
    : `O gráfico mostra os ${d.linhas.length} pontos mais recentes.`;
}

export interface PropsGrafico extends PropsArtefato<ArtefatoGrafico> {
  /** A pessoa trocou o tipo (o assistente leva ao "Fixar no painel"; o widget grava). */
  onVisual?: (v: VisualGrafico) => void;
  /** Seletor travado (ex.: enquanto o widget grava). */
  travado?: boolean;
}

export function GraficoArtefato({
  artefato: a,
  recorte,
  destino,
  acoes,
  onVisual,
  travado,
}: PropsGrafico) {
  const [pedido, setPedido] = useState<VisualGrafico | undefined>(a.visual);
  const permitidos = visuaisPermitidos(a);
  const visual = visualEfetivo(a, pedido);
  const d = a.kind === 'bars' ? dadosDasBarras(a) : dadosDaSerie(a);
  const nota = [a.note, notaDoGrafico(a, visual, d)].filter(Boolean).join(' ');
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
        <div className="flex min-w-0 flex-col gap-3">
          <SeletorVisual
            permitidos={permitidos}
            valor={visual}
            desligado={travado}
            onChange={(v) => {
              setPedido(v);
              onVisual?.(v);
            }}
          />
          <Desenho a={a} visual={visual} d={d} />
        </div>
      )}
      {d.tabela.linhas.length > 0 && (
        <TabelaAlternativa legenda={a.title} colunas={d.tabela.colunas} linhas={d.tabela.linhas} />
      )}
    </ChartCard>
  );
}
