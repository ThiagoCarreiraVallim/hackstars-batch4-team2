import { MinusIcon, TrendingDownIcon, TrendingUpIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge } from '../components/ui/badge';
import {
  Card,
  CardAction,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/card';
import { cn } from '../lib/utils';
import { TOM_TEXTO, type Tom } from '../status-badge';

export type DirecaoDelta = 'sobe' | 'desce' | 'estavel';
/** Cor do delta. "Subiu" pode ser bom (km/L) ou ruim (custo), por isso o tom é explícito. */
export type TomDelta = 'ok' | 'atencao' | 'critico' | 'neutro';

export interface KpiDelta {
  /** Texto do delta, ex.: "+12,5%" ou "-3 pp". */
  valor: string;
  direcao: DirecaoDelta;
  /** Padrão: sobe → ok, desce → critico, estavel → neutro. */
  tom?: TomDelta;
  /** Texto para leitor de tela, ex.: "alta de 12,5% sobre outubro". */
  descricao?: string;
}

export interface KpiCardProps {
  rotulo: ReactNode;
  valor: ReactNode;
  delta?: KpiDelta;
  /** Linha forte do rodapé, ex.: "↑ 6 pp vs. outubro" ou "Acima do orçado". */
  destaque?: ReactNode;
  /** Cor da linha de destaque (tons do `StatusBadge`). Padrão: neutro. */
  tom?: Tom;
  /** Linha secundária do rodapé, ex.: origem e atualidade do dado. */
  rodape?: ReactNode;
  /** Ícone decorativo ao lado do rótulo. */
  icone?: ReactNode;
  className?: string;
}

const TOM_PADRAO: Record<DirecaoDelta, TomDelta> = {
  sobe: 'ok',
  desce: 'critico',
  estavel: 'neutro',
};

const ICONE: Record<DirecaoDelta, typeof TrendingUpIcon> = {
  sobe: TrendingUpIcon,
  desce: TrendingDownIcon,
  estavel: MinusIcon,
};

/** Indicador (KPI) no padrão `section-cards` do dashboard-01 do shadcn. */
export function KpiCard({
  rotulo,
  valor,
  delta,
  destaque,
  tom = 'neutro',
  rodape,
  icone,
  className,
}: KpiCardProps) {
  const Icone = delta ? ICONE[delta.direcao] : null;
  return (
    <Card className={cn('@container/card gap-4 py-5', className)}>
      <CardHeader className="px-5">
        <CardDescription className="flex items-center gap-2 font-medium">
          {icone && (
            <span aria-hidden="true" className="[&_svg]:size-4">
              {icone}
            </span>
          )}
          {rotulo}
        </CardDescription>
        <CardTitle className="text-2xl font-bold tracking-tight text-ink tabular-nums @[250px]/card:text-3xl">
          {valor}
        </CardTitle>
        {delta && Icone && (
          <CardAction>
            <Badge variant={delta.tom ?? TOM_PADRAO[delta.direcao]} className="tabular-nums">
              <Icone aria-hidden="true" />
              {delta.valor}
              {delta.descricao && <span className="sr-only">{delta.descricao}</span>}
            </Badge>
          </CardAction>
        )}
      </CardHeader>
      {(destaque || rodape) && (
        <CardFooter className="flex-col items-start gap-1 px-5 text-sm">
          {destaque && (
            <div className={cn('line-clamp-2 font-medium', TOM_TEXTO[tom])}>{destaque}</div>
          )}
          {rodape && <div className="text-muted-foreground">{rodape}</div>}
        </CardFooter>
      )}
    </Card>
  );
}
