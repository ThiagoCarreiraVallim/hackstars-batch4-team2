'use client';
// Gráfico de série no tempo com o seletor "Gráfico" no canto (protótipo v14): Linhas,
// Separados (um mini-gráfico por série, último valor em destaque), Barras lado a lado (nunca
// empilhadas) e Tabela (Mês × séries). A escolha fica salva por usuário e por gráfico.
import {
  GraficoBarras,
  GraficoLinha,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  formatarValor,
  type ChartConfig,
  type FormatoValor,
  type LinhaGrafico,
} from '@frota/ui';
import { useId, useState, useSyncExternalStore } from 'react';

export const TIPOS_GRAFICO = [
  { valor: 'linhas', rotulo: 'Linhas' },
  { valor: 'separados', rotulo: 'Separados' },
  { valor: 'barras', rotulo: 'Barras lado a lado' },
  { valor: 'tabela', rotulo: 'Tabela' },
] as const;
export type TipoGrafico = (typeof TIPOS_GRAFICO)[number]['valor'];

export interface SerieGrafico {
  chave: string;
  rotulo: string;
  /** Ex.: `var(--chart-1)`. */
  cor: string;
}

export interface GraficoSerieTempoProps {
  /** Id estável do gráfico (chave da preferência salva). */
  id: string;
  /** Quem está vendo (a preferência é por usuário). */
  usuario: string;
  dados: LinhaGrafico[];
  series: SerieGrafico[];
  padrao?: TipoGrafico;
  formato?: FormatoValor;
  chaveX?: string;
  meta?: number;
  rotuloMeta?: string;
  rotulo: string;
  altura?: number;
}

export const chavePreferencia = (usuario: string, id: string) => `frota:grafico:${usuario}:${id}`;

const valido = (v: string | null): v is TipoGrafico => TIPOS_GRAFICO.some((t) => t.valor === v);

/** Lê a preferência salva (localStorage pode não existir ou estar bloqueado). */
export function lerPreferencia(
  chave: string,
  armazenamento?: Pick<Storage, 'getItem'>,
): TipoGrafico | null {
  try {
    const v = (armazenamento ?? globalThis.localStorage)?.getItem(chave) ?? null;
    return valido(v) ? v : null;
  } catch {
    return null;
  }
}

export function salvarPreferencia(
  chave: string,
  tipo: TipoGrafico,
  armazenamento?: Pick<Storage, 'setItem'>,
): void {
  try {
    (armazenamento ?? globalThis.localStorage)?.setItem(chave, tipo);
  } catch {
    // modo privado ou cota cheia: a escolha só vale nesta visita
  }
}

/** Outra aba mudou a preferência (evento storage). */
function assinarArmazenamento(aviso: () => void): () => void {
  globalThis.addEventListener?.('storage', aviso);
  return () => globalThis.removeEventListener?.('storage', aviso);
}

/** Tipos disponíveis: "Separados" some quando há uma série só. */
export const tiposDisponiveis = (series: number) =>
  TIPOS_GRAFICO.filter((t) => t.valor !== 'separados' || series > 1);

export function GraficoSerieTempo({
  id,
  usuario,
  dados,
  series,
  padrao = 'linhas',
  formato = 'numero',
  chaveX = 'mes',
  meta,
  rotuloMeta,
  rotulo,
  altura = 260,
}: GraficoSerieTempoProps) {
  const chave = chavePreferencia(usuario, id);
  const tipos = tiposDisponiveis(series.length);
  const inicial = tipos.some((t) => t.valor === padrao) ? padrao : 'linhas';
  // a preferência salva só existe no navegador; no servidor vale o padrão do gráfico
  const salvo = useSyncExternalStore(
    assinarArmazenamento,
    () => lerPreferencia(chave),
    () => null,
  );
  const [escolhido, setEscolhido] = useState<TipoGrafico | null>(null);
  const candidato = escolhido ?? salvo ?? inicial;
  const tipo = tipos.some((t) => t.valor === candidato) ? candidato : inicial;
  const idSeletor = useId();
  const escolher = (v: string) => {
    if (!valido(v)) return;
    setEscolhido(v);
    salvarPreferencia(chave, v);
  };
  const config: ChartConfig = Object.fromEntries(
    series.map((s) => [s.chave, { label: s.rotulo, color: s.cor }]),
  );
  const chaves = series.map((s) => s.chave);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-end gap-2">
        <Label htmlFor={idSeletor} className="text-xs text-muted-foreground">
          Gráfico
        </Label>
        <Select value={tipo} onValueChange={escolher}>
          <SelectTrigger id={idSeletor} size="sm" className="h-11 w-44 sm:h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="rounded-xl">
            {tipos.map((t) => (
              <SelectItem key={t.valor} value={t.valor}>
                {t.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {tipo === 'linhas' && (
        <GraficoLinha
          dados={dados}
          config={config}
          rotulo={rotulo}
          formato={formato}
          chaveX={chaveX}
          series={chaves}
          meta={meta}
          rotuloMeta={rotuloMeta}
          altura={altura}
        />
      )}
      {tipo === 'separados' && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {series.map((s) => {
            const ultimo = [...dados]
              .reverse()
              .find((d) => d[s.chave] !== null && d[s.chave] !== undefined);
            return (
              <li key={s.chave} className="flex flex-col gap-1 rounded-lg border p-3">
                <span className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-medium text-ink">{s.rotulo}</span>
                  <strong className="text-lg tabular-nums">
                    {formatarValor(ultimo?.[s.chave], formato)}
                  </strong>
                </span>
                <GraficoLinha
                  dados={dados}
                  config={{ [s.chave]: { label: s.rotulo, color: s.cor } }}
                  rotulo={`${rotulo}: ${s.rotulo}`}
                  formato={formato}
                  chaveX={chaveX}
                  series={[s.chave]}
                  meta={meta}
                  rotuloMeta={rotuloMeta}
                  legenda={false}
                  altura={120}
                />
              </li>
            );
          })}
        </ul>
      )}
      {tipo === 'barras' && (
        <GraficoBarras
          dados={dados}
          config={config}
          rotulo={rotulo}
          formato={formato}
          chaveX={chaveX}
          series={chaves}
          empilhado={false}
          altura={altura}
        />
      )}
      {tipo === 'tabela' && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Mês</TableHead>
              {series.map((s) => (
                <TableHead key={s.chave} className="text-right">
                  {s.rotulo}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {dados.map((d) => (
              <TableRow key={String(d[chaveX])}>
                <TableCell>{String(d[chaveX])}</TableCell>
                {series.map((s) => (
                  <TableCell key={s.chave} className="text-right tabular-nums">
                    {formatarValor(d[s.chave], formato)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
