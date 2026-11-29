'use client';

// Filtros da tabela dinâmica: uma seção recolhível por dimensão, com "Todos", "Nenhum" e um
// checkbox por valor (busca quando há mais de 15 valores).
import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Checkbox,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Input,
  Label,
  Skeleton,
} from '@frota/ui';
import { ChevronDownIcon } from 'lucide-react';
import { useId, useState } from 'react';
import {
  ROTULOS_DIMENSAO_VISAO,
  type ConfigVisao,
  type DimensaoVisao,
} from '@/lib/visao-personalizada/config';
import type { ValorDimensao } from '@/lib/visao-personalizada/pivo';

/** Valores de uma dimensão: lista, ainda carregando, erro ou não pedido. */
export type EstadoValores = ValorDimensao[] | 'carregando' | 'erro' | undefined;

const BUSCA_A_PARTIR_DE = 15;

export function resumoFiltro(marcados: string[] | undefined, valores: EstadoValores): string {
  if (!marcados) return 'todos';
  if (marcados.length === 0) return 'nenhum';
  if (!Array.isArray(valores)) return `${marcados.length} marcados`;
  const n = valores.filter((v) => marcados.includes(v.chave)).length;
  return `${n} de ${valores.length}`;
}

/** Marca/desmarca um valor ("todos" vira a lista sem ele; tudo marcado volta a "todos"). */
export function alternarValor(
  marcados: string[] | undefined,
  chave: string,
  valores: ValorDimensao[],
): string[] | undefined {
  const atual = new Set(marcados ?? valores.map((v) => v.chave));
  if (atual.has(chave)) atual.delete(chave);
  else atual.add(chave);
  return valores.every((v) => atual.has(v.chave)) ? undefined : [...atual];
}

export interface FiltrosVisaoProps {
  config: ConfigVisao;
  dimensoes: DimensaoVisao[];
  valores: (dim: DimensaoVisao) => EstadoValores;
  /** Pede os valores quando a seção abre (se ainda não houver). */
  onAbrir: (dim: DimensaoVisao) => void;
  onChange: (filtros: ConfigVisao['filtros']) => void;
  /** Seções abertas no primeiro render (testes). */
  abertasInicial?: DimensaoVisao[];
}

export function FiltrosVisao({
  config,
  dimensoes,
  valores,
  onAbrir,
  onChange,
  abertasInicial = [],
}: FiltrosVisaoProps) {
  const definir = (dim: DimensaoVisao, marcados: string[] | undefined) => {
    const { [dim]: _, ...resto } = config.filtros;
    onChange(marcados === undefined ? resto : { ...resto, [dim]: marcados });
  };
  const algum = dimensoes.some((d) => config.filtros[d] !== undefined);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold text-ink">
          <h2>Filtros</h2>
        </CardTitle>
        <CardDescription>
          Marque o que entra e desmarque o que sai, como numa tabela dinâmica.
        </CardDescription>
        <CardAction>
          <Button type="button" variant="outline" disabled={!algum} onClick={() => onChange({})}>
            Limpar filtros
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col divide-y rounded-xl border">
          {dimensoes.map((d) => (
            <SecaoFiltro
              key={d}
              dim={d}
              marcados={config.filtros[d]}
              valores={valores(d)}
              abertaInicial={abertasInicial.includes(d)}
              onAbrir={() => onAbrir(d)}
              onDefinir={(m) => definir(d, m)}
            />
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function SecaoFiltro({
  dim,
  marcados,
  valores,
  abertaInicial,
  onAbrir,
  onDefinir,
}: {
  dim: DimensaoVisao;
  marcados: string[] | undefined;
  valores: EstadoValores;
  abertaInicial: boolean;
  onAbrir: () => void;
  onDefinir: (marcados: string[] | undefined) => void;
}) {
  const id = useId();
  const [aberta, setAberta] = useState(abertaInicial);
  const [busca, setBusca] = useState('');
  const rotulo = ROTULOS_DIMENSAO_VISAO[dim];
  const lista = Array.isArray(valores) ? valores : [];
  const termo = busca.trim().toLowerCase();
  const visiveis = termo ? lista.filter((v) => v.rotulo.toLowerCase().includes(termo)) : lista;
  return (
    <Collapsible
      open={aberta}
      onOpenChange={(a) => {
        setAberta(a);
        if (a) onAbrir();
      }}
      className="px-3 py-1"
    >
      <CollapsibleTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="w-full justify-between px-2 has-[>svg]:px-2"
        >
          <span className="font-medium text-ink">{rotulo}</span>
          <span className="ml-auto text-xs font-normal text-muted-foreground">
            {resumoFiltro(marcados, valores)}
          </span>
          <ChevronDownIcon
            aria-hidden="true"
            className={aberta ? 'rotate-180 transition-transform' : 'transition-transform'}
          />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-2 px-2 pb-3">
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => onDefinir(undefined)}>
            Todos
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => onDefinir([])}>
            Nenhum
          </Button>
        </div>
        {valores === 'carregando' || valores === undefined ? (
          <div
            aria-busy="true"
            aria-label={`Carregando valores de ${rotulo}`}
            className="flex flex-col gap-2"
          >
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-6 w-1/2" />
          </div>
        ) : valores === 'erro' ? (
          <p className="text-sm text-muted-foreground">Não foi possível carregar os valores.</p>
        ) : (
          <>
            {lista.length > BUSCA_A_PARTIR_DE && (
              <Input
                type="search"
                aria-label={`Buscar em ${rotulo}`}
                placeholder="Buscar…"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="h-11"
              />
            )}
            {lista.length === 0 && (
              <p className="text-sm text-muted-foreground">Sem valores no período.</p>
            )}
            <ul className="flex max-h-64 flex-col overflow-y-auto">
              {visiveis.map((v) => {
                const cid = `${id}-${v.chave}`;
                const marcado = !marcados || marcados.includes(v.chave);
                return (
                  <li key={v.chave} className="flex min-h-11 items-center gap-3">
                    <Checkbox
                      id={cid}
                      checked={marcado}
                      onCheckedChange={() => onDefinir(alternarValor(marcados, v.chave, lista))}
                    />
                    <Label htmlFor={cid} className="flex-1 cursor-pointer py-2 font-normal">
                      {v.rotulo}
                    </Label>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </CollapsibleContent>
    </Collapsible>
  );
}
