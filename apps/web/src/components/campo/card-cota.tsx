// "Cota de combustível do mês" no Início: do veículo (gasto + saldo do cartão no Prime) e
// da pessoa (todos os veículos). Origem e atualidade do dado do Prime (F01).
import {
  AvisoSimulado,
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Separator,
  buttonVariants,
  cn,
} from '@frota/ui';
import Link from 'next/link';
import type { CotaDoMes } from '@/lib/campo/cota';
import { formatarKm, formatarMoeda, formatarNumero, tempoRelativo } from '@/lib/formatar';

const litros = (l: number) => `${formatarNumero(l)} L`;

function Barra({ percentual, rotulo }: { percentual: number; rotulo: string }) {
  const valor = Math.min(100, Math.max(0, Math.round(percentual)));
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={valor}
      className="h-2 w-full overflow-hidden rounded-full bg-muted"
    >
      <div
        className={cn(
          'h-full rounded-full',
          percentual > 100 ? 'bg-critico' : percentual >= 85 ? 'bg-atencao' : 'bg-primary',
        )}
        style={{ width: `${valor}%` }}
      />
    </div>
  );
}

export function CardCota({ cota, agora }: { cota: CotaDoMes; agora: Date }) {
  const { veiculo, pessoa } = cota;
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>Cota de combustível do mês</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-4 text-sm">
        <section className="flex flex-col gap-2" aria-label="Do veículo">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-ink">Do veículo</h3>
            {veiculo.saldo && (
              <Badge variant={veiculo.saldo.faixa.tom}>{veiculo.saldo.faixa.rotulo}</Badge>
            )}
          </div>
          <p className="tabular-nums">
            Gasto no mês: <strong>{formatarMoeda(veiculo.gasto.reais)}</strong> ·{' '}
            {litros(veiculo.gasto.litros)}
          </p>
          {veiculo.saldo ? (
            <>
              <p className="tabular-nums">
                Saldo do cartão: {formatarMoeda(veiculo.saldo.usado)} de{' '}
                {formatarMoeda(veiculo.saldo.contratado)}
              </p>
              <Barra percentual={veiculo.saldo.percentual} rotulo="Uso do saldo do cartão" />
            </>
          ) : (
            <p className="text-muted-foreground">Saldo do cartão não informado pelo Prime</p>
          )}
          {veiculo.atualizadoEm && (
            <p className="text-xs text-muted-foreground">
              Prime · atualizado {tempoRelativo(veiculo.atualizadoEm, agora)}
            </p>
          )}
        </section>
        <Separator />
        <section className="flex flex-col gap-2" aria-label="Sua cota">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-semibold text-ink">Sua (pessoa)</h3>
            {pessoa.faixa && <Badge variant={pessoa.faixa.tom}>{pessoa.faixa.rotulo}</Badge>}
          </div>
          <p className="tabular-nums">
            {litros(pessoa.gasto.litros)} · {formatarMoeda(pessoa.gasto.reais)} em todos os veículos
          </p>
          {pessoa.limiteLitros ? (
            <>
              <p className="tabular-nums">
                {litros(pessoa.gasto.litros)} de {litros(pessoa.limiteLitros)}
              </p>
              <Barra
                percentual={(pessoa.gasto.litros / pessoa.limiteLitros) * 100}
                rotulo="Uso da sua cota"
              />
            </>
          ) : (
            <p className="text-muted-foreground">Sem limite definido pela gestão</p>
          )}
        </section>
        <Separator />
        <p className="tabular-nums">
          Km registrados no mês: {cota.kmNoMes === null ? '—' : formatarKm(cota.kmNoMes)}
        </p>
        {cota.simulado && <AvisoSimulado texto="dados simulados" />}
        <Link href="/campo/postos" className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}>
          Onde abastecer e extrato
        </Link>
      </CardContent>
    </Card>
  );
}
