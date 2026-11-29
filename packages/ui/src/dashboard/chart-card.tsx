import { ArrowRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { AvisoSimulado } from '../aviso-simulado';
import { buttonVariants } from '../components/ui/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '../components/ui/toggle-group';
import { cn } from '../lib/utils';
import { LinkPadrao, type LinkComponent } from '../link';

export interface VisaoGrafico {
  valor: string;
  rotulo: string;
  /** Com href, a troca de visão é um link (Server Component, sem JS). */
  href?: string;
}

export interface ChartCardProps {
  titulo: ReactNode;
  descricao?: ReactNode;
  /** Visões do gráfico (ex.: Mês / Trimestre / Ano, ou Custo / Litros). */
  visoes?: VisaoGrafico[];
  /** Visão ativa (valor). */
  visao?: string;
  /**
   * Troca de visão no cliente (só em Client Component). Sem `href` nas visões e com este
   * callback, aparece `ToggleGroup` no desktop e `Select` no celular.
   */
  onVisaoChange?: (valor: string) => void;
  /** Link "Detalhar" no rodapé do cabeçalho. */
  detalhar?: { href: string; rotulo?: string };
  /** Ações extras no cabeçalho (botão, selo). */
  acoes?: ReactNode;
  /** Marca o card como dado simulado (seed da demo). */
  simulado?: boolean;
  rodape?: ReactNode;
  Link?: LinkComponent;
  className?: string;
  /** O gráfico (GraficoBarras, GraficoLinha…). */
  children: ReactNode;
}

function VisoesLink({
  visoes,
  visao,
  Link,
}: {
  visoes: VisaoGrafico[];
  visao?: string;
  Link: LinkComponent;
}) {
  return (
    <nav
      aria-label="Visão do gráfico"
      className="inline-flex w-fit flex-wrap rounded-lg border shadow-xs"
    >
      {visoes.map((v) => (
        <Link
          key={v.valor}
          href={v.href ?? '#'}
          aria-current={v.valor === visao ? 'page' : undefined}
          className={cn(
            'inline-flex min-h-11 items-center px-3 sm:min-h-9 text-sm font-medium first:rounded-l-lg last:rounded-r-lg not-first:border-l',
            v.valor === visao
              ? 'bg-accent text-accent-foreground'
              : 'text-muted-foreground hover:bg-muted hover:text-foreground',
          )}
        >
          {v.rotulo}
        </Link>
      ))}
    </nav>
  );
}

function VisoesCliente({
  visoes,
  visao,
  onVisaoChange,
}: {
  visoes: VisaoGrafico[];
  visao?: string;
  onVisaoChange: (valor: string) => void;
}) {
  return (
    <>
      <ToggleGroup
        type="single"
        variant="outline"
        value={visao}
        onValueChange={(v) => v && onVisaoChange(v)}
        aria-label="Visão do gráfico"
        className="hidden *:data-[slot=toggle-group-item]:px-3 @[640px]/card:flex"
      >
        {visoes.map((v) => (
          <ToggleGroupItem key={v.valor} value={v.valor}>
            {v.rotulo}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      <Select value={visao} onValueChange={onVisaoChange}>
        <SelectTrigger aria-label="Visão do gráfico" className="w-40 @[640px]/card:hidden">
          <SelectValue placeholder={visoes[0]?.rotulo} />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          {visoes.map((v) => (
            <SelectItem key={v.valor} value={v.valor} className="rounded-lg">
              {v.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </>
  );
}

/**
 * Card de gráfico (padrão `chart-area-interactive` do dashboard-01): título, descrição,
 * troca de visão, ação "Detalhar" e o gráfico como filho.
 */
export function ChartCard({
  titulo,
  descricao,
  visoes,
  visao,
  onVisaoChange,
  detalhar,
  acoes,
  simulado = false,
  rodape,
  Link = LinkPadrao,
  className,
  children,
}: ChartCardProps) {
  const comLinks = !!visoes?.some((v) => v.href);
  const temAcoes = !!visoes?.length || !!acoes || !!detalhar || simulado;
  return (
    <Card className={cn('@container/card gap-4', className)}>
      <CardHeader className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
        <div className="flex min-w-48 flex-1 flex-col gap-1.5">
          <CardTitle className="text-base font-semibold text-ink">
            <h2>{titulo}</h2>
          </CardTitle>
          {descricao && <CardDescription>{descricao}</CardDescription>}
        </div>
        {temAcoes && (
          <CardAction className="flex flex-wrap items-center gap-2">
            {simulado && <AvisoSimulado texto="simulado" />}
            {visoes?.length && comLinks ? (
              <VisoesLink visoes={visoes} visao={visao} Link={Link} />
            ) : null}
            {visoes?.length && !comLinks && onVisaoChange ? (
              <VisoesCliente visoes={visoes} visao={visao} onVisaoChange={onVisaoChange} />
            ) : null}
            {acoes}
            {detalhar && (
              <Link
                href={detalhar.href}
                className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-11 sm:h-9')}
              >
                {detalhar.rotulo ?? 'Detalhar'}
                <ArrowRightIcon aria-hidden="true" />
              </Link>
            )}
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="px-2 sm:px-6">{children}</CardContent>
      {rodape && <CardFooter className="text-sm text-muted-foreground">{rodape}</CardFooter>}
    </Card>
  );
}
