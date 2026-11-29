// "Seu veículo" no Início: situação do checklist, placa, modelo, vínculo no Prime e km.
import {
  AvisoSimulado,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  buttonVariants,
  cn,
} from '@frota/ui';
import Link from 'next/link';
import type { VeiculoDoContexto } from '@/lib/campo/contexto';
import { BADGE_SITUACAO } from '@/lib/campo/situacao';
import { formatarKm, formatarPlaca } from '@/lib/formatar';

const VINCULO: Record<string, string> = {
  proprio: 'Próprio',
  locado: 'Locado',
  emprestado: 'Emprestado',
};

export function textoVinculo(v: Pick<VeiculoDoContexto, 'prime' | 'contrato'>): string {
  if (v.prime?.vinculo) return VINCULO[v.prime.vinculo]!;
  if (!v.contrato) return 'Vínculo não informado';
  return v.contrato === 'proprio' ? 'Próprio' : 'Locado';
}

export function CardVeiculo({ veiculo }: { veiculo: VeiculoDoContexto }) {
  const badge = veiculo.situacao ? BADGE_SITUACAO[veiculo.situacao.status] : null;
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="flex items-center justify-between gap-2 px-4">
        <CardTitle className="text-sm text-muted-foreground">Seu veículo</CardTitle>
        {badge && <Badge variant={badge.tom}>{badge.rotulo}</Badge>}
      </CardHeader>
      <CardContent className="flex flex-col gap-2 px-4">
        <span className="text-[28px] leading-tight font-bold text-ink tabular-nums">
          {formatarPlaca(veiculo.placa)}
        </span>
        <span className="text-sm text-muted-foreground">
          {veiculo.modelo} · {textoVinculo(veiculo)} · {formatarKm(veiculo.kmAtual)}
        </span>
        {veiculo.simulado && <AvisoSimulado texto="veículo simulado" />}
        <Link
          href={`/campo/checklist?veiculo_id=${encodeURIComponent(veiculo.id)}`}
          className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
        >
          Fazer checklist
        </Link>
      </CardContent>
    </Card>
  );
}
