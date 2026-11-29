'use client';

import { useId, useState, type ReactNode } from 'react';
import { Button } from '../components/ui/button';
import { Label } from '../components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';
import { cn } from '../lib/utils';

export type PeriodoFiltro = 'mes' | '3m' | '6m' | 'ano';

export const PERIODOS_FILTRO: { valor: PeriodoFiltro; rotulo: string }[] = [
  { valor: 'mes', rotulo: 'Mês atual' },
  { valor: '3m', rotulo: '3 meses' },
  { valor: '6m', rotulo: '6 meses' },
  { valor: 'ano', rotulo: 'Ano' },
];

/** Valor da opção "todas" nos selects (o Select do Radix não aceita valor vazio). */
export const FILTRO_TODOS = 'todos';

export type ChaveFiltro = 'empresa' | 'cidade' | 'filial' | 'departamento' | (string & {});

export interface FiltroSelect {
  chave: ChaveFiltro;
  rotulo: string;
  opcoes: { valor: string; rotulo: string }[];
  /** Valor atual; vazio ou `FILTRO_TODOS` = todas. */
  valor?: string;
  /** Texto da opção "todas". Padrão: "Todas". */
  rotuloTodos?: string;
}

export interface FiltroRecolhido {
  /** Resumo do que está filtrado, ex.: "Grupo · 12 meses completos". */
  resumo: ReactNode;
  /** Quantos filtros estão ligados (aparece no botão). */
  ativos?: number;
  /** Nota ao lado do resumo, ex.: "mês atual parcial". */
  dica?: ReactNode;
  /** Painel começa aberto. Padrão: false. */
  abertoInicial?: boolean;
}

export interface FiltroBarProps {
  periodo?: PeriodoFiltro;
  onPeriodoChange?: (periodo: PeriodoFiltro) => void;
  /** Selects de recorte (empresa, cidade, filial, departamento), na ordem de exibição. */
  filtros?: FiltroSelect[];
  /** Recebe `FILTRO_TODOS` quando a pessoa escolhe "Todas". */
  onFiltroChange?: (chave: ChaveFiltro, valor: string) => void;
  /** Mostra os chips de período. Padrão: true. */
  comPeriodo?: boolean;
  /** Ações à direita (ex.: exportar, limpar filtros). */
  acoes?: ReactNode;
  /**
   * Filtros recolhidos: uma linha "Mostrando: …" e o botão "⚙ Filtros (n)", que abre o painel
   * completo. Sem esta prop, o painel aparece sempre (como antes).
   */
  recolhido?: FiltroRecolhido;
  /** Controles extras dentro do painel (ex.: chips de empresa, período de/até). */
  children?: ReactNode;
  className?: string;
}

/**
 * Barra de filtros controlada: chips de período e selects de recorte. Só visual; quem usa
 * decide o que fazer com a mudança (estado local ou searchParams).
 */
export function FiltroBar({ recolhido, className, ...props }: FiltroBarProps) {
  const id = useId();
  const [aberto, setAberto] = useState(recolhido?.abertoInicial ?? false);
  if (!recolhido) return <PainelFiltros {...props} className={className} />;
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2">
        <p className="text-sm">
          <span className="text-muted-foreground">Mostrando:</span>{' '}
          <strong className="font-semibold text-ink">{recolhido.resumo}</strong>
          {recolhido.dica && (
            <span className="ml-2 text-xs text-muted-foreground">{recolhido.dica}</span>
          )}
        </p>
        <Button
          type="button"
          variant="outline"
          aria-expanded={aberto}
          aria-controls={id}
          onClick={() => setAberto((a) => !a)}
        >
          <span aria-hidden="true">⚙</span> {`Filtros (${recolhido.ativos ?? 0})`}
        </Button>
      </div>
      {aberto && <PainelFiltros {...props} id={id} />}
    </div>
  );
}

function PainelFiltros({
  periodo = 'mes',
  onPeriodoChange,
  filtros = [],
  onFiltroChange,
  comPeriodo = true,
  acoes,
  children,
  className,
  id,
}: Omit<FiltroBarProps, 'recolhido'> & { id?: string }) {
  return (
    <div
      id={id}
      role="search"
      aria-label="Filtros"
      className={cn('flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3', className)}
    >
      {comPeriodo && (
        <div className="flex flex-col gap-1.5">
          <span id="filtro-periodo" className="text-xs font-medium text-muted-foreground">
            Período
          </span>
          <ToggleGroup
            type="single"
            variant="outline"
            value={periodo}
            onValueChange={(v) => v && onPeriodoChange?.(v as PeriodoFiltro)}
            aria-labelledby="filtro-periodo"
            className="flex-wrap"
          >
            {PERIODOS_FILTRO.map((p) => (
              <ToggleGroupItem key={p.valor} value={p.valor} className="h-11 px-3">
                {p.rotulo}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      )}
      {filtros.map((f) => {
        const id = `filtro-${f.chave}`;
        return (
          <div key={f.chave} className="flex min-w-40 flex-col gap-1.5">
            <Label htmlFor={id} className="text-xs text-muted-foreground">
              {f.rotulo}
            </Label>
            <Select
              value={f.valor || FILTRO_TODOS}
              onValueChange={(v) => onFiltroChange?.(f.chave, v)}
            >
              <SelectTrigger id={id} className="h-11 w-full data-[size=default]:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="rounded-xl">
                <SelectItem value={FILTRO_TODOS}>{f.rotuloTodos ?? 'Todas'}</SelectItem>
                {f.opcoes.map((o) => (
                  <SelectItem key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        );
      })}
      {children}
      {acoes && <div className="ml-auto flex items-center gap-2">{acoes}</div>}
    </div>
  );
}
