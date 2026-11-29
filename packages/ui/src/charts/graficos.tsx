'use client';

// Gráficos prontos sobre o ChartContainer do shadcn (recharts). Todas as props são
// serializáveis (dados, config, nomes de formato), então a página (Server Component) passa
// tudo direto. Cores vêm do `config` (`color: 'var(--chart-1)'`), nunca hex solto.
import { useId, type ReactElement } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Label,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '../components/ui/chart';
import { cn } from '../lib/utils';
import { formatarValor, somarSerie, type FormatoValor, type LinhaGrafico } from './formato';

export interface GraficoBaseProps {
  dados: LinhaGrafico[];
  /** Rótulo e cor de cada série/categoria, ex.: `{ combustivel: { label: 'Combustível', color: 'var(--chart-1)' } }`. */
  config: ChartConfig;
  /** Nome acessível do gráfico (leitor de tela). */
  rotulo: string;
  /** Formato do valor no tooltip e no eixo. Padrão: `numero`. */
  formato?: FormatoValor;
  /** Mostra a legenda embaixo. Padrão: true quando há mais de uma série. */
  legenda?: boolean;
  /** Altura em px. Padrão: 260. */
  altura?: number;
  className?: string;
}

/** Legenda que quebra a linha no celular (até 8 itens em 360 px). */
const LEGENDA_QUEBRA = 'flex-wrap gap-x-4 gap-y-1';

/** Eixo de moeda fica compacto ("R$ 48 mil"); o tooltip mostra o valor cheio. */
function formatoEixo(formato: FormatoValor): FormatoValor {
  return formato === 'moeda' ? 'moeda-compacta' : formato;
}

function Moldura({
  config,
  rotulo,
  altura = 260,
  className,
  children,
}: Pick<GraficoBaseProps, 'config' | 'rotulo' | 'altura' | 'className'> & {
  children: ReactElement;
}) {
  return (
    <ChartContainer
      config={config}
      role="img"
      aria-label={rotulo}
      className={cn('aspect-auto w-full', className)}
      style={{ height: altura }}
    >
      {children}
    </ChartContainer>
  );
}

function tooltip(formato: FormatoValor, indicator: 'dot' | 'line' = 'dot') {
  return (
    <ChartTooltip
      cursor={false}
      content={
        <ChartTooltipContent
          indicator={indicator}
          valueFormatter={(v) => formatarValor(v, formato)}
        />
      }
    />
  );
}

function idSeguro(id: string) {
  return id.replace(/[^a-zA-Z0-9_-]/g, '');
}

// ---------------------------------------------------------------------------------------

export interface GraficoBarrasProps extends GraficoBaseProps {
  /** Campo da categoria no eixo X (ex.: `mes`). */
  chaveX: string;
  /** Campos numéricos (chaves do `config`). */
  series: string[];
  empilhado?: boolean;
  /** Valor de `chaveX` do mês ainda aberto: a barra sai hachurada e ganha nota. */
  mesParcial?: string;
}

/** Barras verticais (ex.: custo por mês), com mês parcial hachurado opcional. */
export function GraficoBarras({
  dados,
  config,
  rotulo,
  formato = 'numero',
  legenda,
  altura,
  className,
  chaveX,
  series,
  empilhado = false,
  mesParcial,
}: GraficoBarrasProps) {
  const id = idSeguro(useId());
  const comLegenda = legenda ?? series.length > 1;
  return (
    <div className="flex flex-col gap-2">
      <Moldura config={config} rotulo={rotulo} altura={altura} className={className}>
        <BarChart accessibilityLayer data={dados} margin={{ left: 4, right: 4, top: 8 }}>
          <defs>
            {series.map((s) => (
              <pattern
                key={s}
                id={`hachura-${id}-${s}`}
                width="6"
                height="6"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="6" height="6" fill={`var(--color-${s})`} fillOpacity={0.25} />
                <line x1="0" y1="0" x2="0" y2="6" stroke={`var(--color-${s})`} strokeWidth="3" />
              </pattern>
            ))}
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis dataKey={chaveX} tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis
            tickLine={false}
            axisLine={false}
            width={64}
            tickFormatter={(v) => formatarValor(v, formatoEixo(formato))}
          />
          {tooltip(formato)}
          {comLegenda && (
            <ChartLegend content={<ChartLegendContent className={LEGENDA_QUEBRA} />} />
          )}
          {series.map((s, i) => (
            <Bar
              key={s}
              dataKey={s}
              stackId={empilhado ? 'pilha' : undefined}
              fill={`var(--color-${s})`}
              radius={empilhado ? (i === series.length - 1 ? [6, 6, 0, 0] : 0) : [6, 6, 0, 0]}
            >
              {mesParcial !== undefined &&
                dados.map((linha) => (
                  <Cell
                    key={String(linha[chaveX])}
                    fill={
                      String(linha[chaveX]) === mesParcial
                        ? `url(#hachura-${id}-${s})`
                        : `var(--color-${s})`
                    }
                  />
                ))}
            </Bar>
          ))}
        </BarChart>
      </Moldura>
      {mesParcial !== undefined && (
        <p className="text-xs text-muted-foreground">
          <span
            aria-hidden="true"
            className="mr-1 inline-block size-2.5 rounded-[2px] bg-[repeating-linear-gradient(45deg,var(--muted-foreground)_0_2px,transparent_2px_4px)] align-middle"
          />
          {mesParcial}: mês parcial (ainda aberto)
        </p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------

export interface GraficoBarrasHorizontaisProps extends GraficoBaseProps {
  /** Campo da categoria no eixo Y (ex.: `filial`). */
  chaveCategoria: string;
  series: string[];
  empilhado?: boolean;
  /** Largura reservada aos rótulos das categorias, em px. Padrão: 120. */
  larguraRotulo?: number;
}

/** Barras horizontais (ex.: ranking de filiais, custo por categoria). */
export function GraficoBarrasHorizontais({
  dados,
  config,
  rotulo,
  formato = 'numero',
  legenda,
  altura,
  className,
  chaveCategoria,
  series,
  empilhado = false,
  larguraRotulo = 120,
}: GraficoBarrasHorizontaisProps) {
  const comLegenda = legenda ?? series.length > 1;
  return (
    <Moldura
      config={config}
      rotulo={rotulo}
      altura={altura ?? Math.max(160, dados.length * 40 + 40)}
      className={className}
    >
      <BarChart accessibilityLayer data={dados} layout="vertical" margin={{ left: 4, right: 16 }}>
        <CartesianGrid horizontal={false} />
        <YAxis
          type="category"
          dataKey={chaveCategoria}
          tickLine={false}
          axisLine={false}
          width={larguraRotulo}
        />
        <XAxis
          type="number"
          tickLine={false}
          axisLine={false}
          tickFormatter={(v) => formatarValor(v, formatoEixo(formato))}
        />
        {tooltip(formato)}
        {comLegenda && <ChartLegend content={<ChartLegendContent className={LEGENDA_QUEBRA} />} />}
        {series.map((s, i) => (
          <Bar
            key={s}
            dataKey={s}
            stackId={empilhado ? 'pilha' : undefined}
            fill={`var(--color-${s})`}
            radius={empilhado ? (i === series.length - 1 ? [0, 6, 6, 0] : 0) : [0, 6, 6, 0]}
          />
        ))}
      </BarChart>
    </Moldura>
  );
}

// ---------------------------------------------------------------------------------------

export interface GraficoLinhaProps extends GraficoBaseProps {
  chaveX: string;
  series: string[];
  /** Valor da meta: vira linha horizontal tracejada. */
  meta?: number;
  /** Texto da meta. Padrão: "Meta". */
  rotuloMeta?: string;
}

/** Linhas (ex.: km/L por mês) com linha de meta tracejada opcional. */
export function GraficoLinha({
  dados,
  config,
  rotulo,
  formato = 'numero',
  legenda,
  altura,
  className,
  chaveX,
  series,
  meta,
  rotuloMeta = 'Meta',
}: GraficoLinhaProps) {
  const comLegenda = legenda ?? series.length > 1;
  return (
    <Moldura config={config} rotulo={rotulo} altura={altura} className={className}>
      <LineChart accessibilityLayer data={dados} margin={{ left: 4, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={chaveX} tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(v) => formatarValor(v, formatoEixo(formato))}
        />
        {tooltip(formato, 'line')}
        {comLegenda && <ChartLegend content={<ChartLegendContent className={LEGENDA_QUEBRA} />} />}
        {meta !== undefined && (
          <ReferenceLine
            y={meta}
            stroke="var(--muted-foreground)"
            strokeDasharray="6 4"
            ifOverflow="extendDomain"
          >
            <Label
              value={`${rotuloMeta}: ${formatarValor(meta, formato)}`}
              position="insideTopRight"
              className="fill-muted-foreground text-xs"
            />
          </ReferenceLine>
        )}
        {series.map((s) => (
          <Line
            key={s}
            dataKey={s}
            type="monotone"
            stroke={`var(--color-${s})`}
            strokeWidth={2.5}
            dot={false}
            activeDot={{ r: 4 }}
          />
        ))}
      </LineChart>
    </Moldura>
  );
}

// ---------------------------------------------------------------------------------------

export interface GraficoAreaProps extends GraficoBaseProps {
  chaveX: string;
  series: string[];
  empilhado?: boolean;
}

/** Área com degradê (padrão do `chart-area-interactive` do dashboard-01). */
export function GraficoArea({
  dados,
  config,
  rotulo,
  formato = 'numero',
  legenda,
  altura,
  className,
  chaveX,
  series,
  empilhado = false,
}: GraficoAreaProps) {
  const id = idSeguro(useId());
  const comLegenda = legenda ?? series.length > 1;
  return (
    <Moldura config={config} rotulo={rotulo} altura={altura} className={className}>
      <AreaChart accessibilityLayer data={dados} margin={{ left: 4, right: 12, top: 12 }}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s} id={`area-${id}-${s}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={`var(--color-${s})`} stopOpacity={0.6} />
              <stop offset="95%" stopColor={`var(--color-${s})`} stopOpacity={0.05} />
            </linearGradient>
          ))}
        </defs>
        <CartesianGrid vertical={false} />
        <XAxis dataKey={chaveX} tickLine={false} axisLine={false} tickMargin={8} />
        <YAxis
          tickLine={false}
          axisLine={false}
          width={64}
          tickFormatter={(v) => formatarValor(v, formatoEixo(formato))}
        />
        {tooltip(formato)}
        {comLegenda && <ChartLegend content={<ChartLegendContent className={LEGENDA_QUEBRA} />} />}
        {series.map((s) => (
          <Area
            key={s}
            dataKey={s}
            type="natural"
            stackId={empilhado ? 'pilha' : undefined}
            stroke={`var(--color-${s})`}
            fill={`url(#area-${id}-${s})`}
            strokeWidth={2}
          />
        ))}
      </AreaChart>
    </Moldura>
  );
}

// ---------------------------------------------------------------------------------------

export interface GraficoDonutProps extends GraficoBaseProps {
  /** Campo com o nome da fatia; o valor dele é a chave no `config` (cor e rótulo). */
  chaveNome: string;
  /** Campo numérico da fatia. */
  chaveValor: string;
  /** Texto embaixo do total, no centro. Padrão: "total". */
  rotuloTotal?: string;
  /** Total no centro; padrão: soma de `chaveValor`. */
  total?: number;
  /** false = pizza cheia (sem o furo nem o total no centro). Padrão: true. */
  vazado?: boolean;
}

/** Donut com o total no centro (ex.: custo por categoria, mix de combustível). */
export function GraficoDonut({
  dados,
  config,
  rotulo,
  formato = 'numero',
  legenda = true,
  altura = 240,
  className,
  chaveNome,
  chaveValor,
  rotuloTotal = 'total',
  total,
  vazado = true,
}: GraficoDonutProps) {
  const soma = total ?? somarSerie(dados, chaveValor);
  return (
    <Moldura config={config} rotulo={rotulo} altura={altura} className={className}>
      <PieChart>
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              hideLabel
              nameKey={chaveNome}
              valueFormatter={(v) => formatarValor(v, formato)}
            />
          }
        />
        {legenda && (
          <ChartLegend
            content={<ChartLegendContent nameKey={chaveNome} className={LEGENDA_QUEBRA} />}
          />
        )}
        <Pie
          data={dados}
          dataKey={chaveValor}
          nameKey={chaveNome}
          innerRadius={vazado ? '64%' : 0}
          outerRadius="85%"
          strokeWidth={2}
          stroke="var(--card)"
        >
          {dados.map((linha) => (
            <Cell key={String(linha[chaveNome])} fill={`var(--color-${linha[chaveNome]})`} />
          ))}
          {vazado && (
            <Label
              content={({ viewBox }) => {
                if (!viewBox || !('cx' in viewBox) || !('cy' in viewBox)) return null;
                return (
                  <text x={viewBox.cx} y={viewBox.cy} textAnchor="middle" dominantBaseline="middle">
                    <tspan
                      x={viewBox.cx}
                      y={viewBox.cy}
                      className="fill-foreground text-base font-bold tabular-nums"
                    >
                      {formatarValor(soma, formatoEixo(formato))}
                    </tspan>
                    <tspan
                      x={viewBox.cx}
                      y={(viewBox.cy ?? 0) + 18}
                      className="fill-muted-foreground text-xs"
                    >
                      {rotuloTotal}
                    </tspan>
                  </text>
                );
              }}
            />
          )}
        </Pie>
      </PieChart>
    </Moldura>
  );
}

/** Pizza cheia (o mesmo donut sem o furo): participação de cada parte no todo. */
export function GraficoPizza(props: Omit<GraficoDonutProps, 'vazado' | 'rotuloTotal' | 'total'>) {
  return <GraficoDonut {...props} vazado={false} />;
}

// ---------------------------------------------------------------------------------------

export interface GraficoRadarProps extends GraficoBaseProps {
  /** Campo de cada ponta do radar (ex.: `filial`, `indicador`). */
  chaveCategoria: string;
  series: string[];
  /** Rótulo das pontas cortado neste tamanho (cabe em 360 px). Padrão: 14. */
  maxRotulo?: number;
}

function cortarRotulo(v: unknown, max: number): string {
  const t = String(v ?? '');
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`;
}

/** Radar (perfil de várias categorias), uma área por série. */
export function GraficoRadar({
  dados,
  config,
  rotulo,
  formato = 'numero',
  legenda,
  altura = 280,
  className,
  chaveCategoria,
  series,
  maxRotulo = 14,
}: GraficoRadarProps) {
  const comLegenda = legenda ?? series.length > 1;
  return (
    <Moldura config={config} rotulo={rotulo} altura={altura} className={className}>
      <RadarChart accessibilityLayer data={dados} outerRadius="70%">
        {tooltip(formato, 'line')}
        {comLegenda && <ChartLegend content={<ChartLegendContent className={LEGENDA_QUEBRA} />} />}
        <PolarGrid />
        <PolarAngleAxis
          dataKey={chaveCategoria}
          tick={{ fontSize: 11 }}
          tickFormatter={(v) => cortarRotulo(v, maxRotulo)}
        />
        {series.map((s) => (
          <Radar
            key={s}
            dataKey={s}
            fill={`var(--color-${s})`}
            fillOpacity={series.length > 1 ? 0.25 : 0.5}
            stroke={`var(--color-${s})`}
            strokeWidth={2}
            dot={{ r: 3, fillOpacity: 1 }}
          />
        ))}
      </RadarChart>
    </Moldura>
  );
}

// ---------------------------------------------------------------------------------------

export interface GraficoRadialProps extends GraficoBaseProps {
  /** Campo com o nome do anel; o valor dele é a chave no `config` (cor e rótulo). */
  chaveNome: string;
  chaveValor: string;
  /** Valor do anel cheio (ex.: 1 = 100% de uma meta). Padrão: o maior valor. */
  maximo?: number;
}

/** Barras radiais (progresso de meta, participação), um anel por categoria. */
export function GraficoRadial({
  dados,
  config,
  rotulo,
  formato = 'numero',
  legenda = true,
  altura = 260,
  className,
  chaveNome,
  chaveValor,
  maximo,
}: GraficoRadialProps) {
  // o shadcn pinta cada anel pelo `fill` da linha (cor do config, chave = nome do anel)
  const linhas = dados.map((l) => ({ ...l, fill: `var(--color-${l[chaveNome]})` }));
  return (
    <Moldura config={config} rotulo={rotulo} altura={altura} className={className}>
      <RadialBarChart
        accessibilityLayer
        data={linhas}
        innerRadius="22%"
        outerRadius="92%"
        startAngle={90}
        endAngle={-270}
      >
        <PolarAngleAxis
          type="number"
          domain={[0, maximo ?? 'dataMax']}
          tick={false}
          axisLine={false}
        />
        <ChartTooltip
          cursor={false}
          content={
            <ChartTooltipContent
              hideLabel
              nameKey={chaveNome}
              valueFormatter={(v) => formatarValor(v, formato)}
            />
          }
        />
        {legenda && (
          <ChartLegend
            content={<ChartLegendContent nameKey={chaveNome} className={LEGENDA_QUEBRA} />}
          />
        )}
        <RadialBar dataKey={chaveValor} background cornerRadius={6} />
      </RadialBarChart>
    </Moldura>
  );
}
