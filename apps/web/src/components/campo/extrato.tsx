// Aba Postos do /campo: último abastecimento e extrato do veículo (transações do Prime). O
// frentista lança; o condutor só consulta. Recusa mostra o motivo real e o texto do Prime.
import {
  AvisoSimulado,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  buttonVariants,
} from '@frota/ui';
import Link from 'next/link';
import type { AbastecimentoCampo } from '@/lib/campo/api';
import {
  combustivelDoAbastecimento,
  mensagemDoPrime,
  motivoDaRecusa,
  precoPorLitro,
  type Extrato,
} from '@/lib/campo/abastecimentos';
import type { Carga } from '@/lib/campo/carga';
import { formatarDataHora, formatarKm, formatarMoeda, formatarPlaca } from '@/lib/formatar';
import { ErroCard } from './estados';

const litros = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
const formatarLitros = (l: number) => `${litros.format(l)} L`;

function Selo({ a }: { a: AbastecimentoCampo }) {
  return a.status === 'recusado' ? (
    <Badge variant="critico">Recusado</Badge>
  ) : (
    <Badge variant="ok">Lançado pelo posto</Badge>
  );
}

function Motivo({ a, resumido = false }: { a: AbastecimentoCampo; resumido?: boolean }) {
  if (a.status !== 'recusado') return null;
  const motivo = motivoDaRecusa(a);
  const prime = resumido ? null : mensagemDoPrime(a);
  if (!motivo && !prime) return null;
  return (
    <div className="flex flex-col gap-0.5 text-sm break-words text-critico">
      {motivo && <p className="font-medium">{motivo}</p>}
      {prime && <p className="text-xs">{prime}</p>}
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="truncate font-medium text-ink tabular-nums">{valor}</dd>
    </div>
  );
}

export function CardUltimoAbastecimento({ carga }: { carga: Carga<Extrato> }) {
  const a = carga.ok ? carga.dado.itens[0] : undefined;
  const preco = a ? precoPorLitro(a) : null;
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Último abastecimento</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!carga.ok ? (
          <ErroCard secao="o último abastecimento" proibido={carga.proibido} />
        ) : !a ? (
          <p className="text-sm text-muted-foreground">Nenhum abastecimento ainda.</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-2xl font-bold text-ink tabular-nums">{formatarMoeda(a.valor)}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Selo a={a} />
                {a.simulado && <AvisoSimulado texto="simulado" />}
              </div>
            </div>
            <p className="font-semibold break-words text-ink">{a.posto}</p>
            <Motivo a={a} />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <Dado rotulo="Combustível" valor={combustivelDoAbastecimento(a)} />
              <Dado rotulo="Litros" valor={formatarLitros(a.litros)} />
              <Dado rotulo="R$/L" valor={preco === null ? '—' : formatarMoeda(preco)} />
              <Dado rotulo="Km" valor={a.km === null ? '—' : formatarKm(a.km)} />
              <Dado rotulo="Data e hora" valor={formatarDataHora(a.ocorridoEm)} />
            </dl>
          </>
        )}
      </CardContent>
    </Card>
  );
}

export function CardExtrato({ carga, placa }: { carga: Carga<Extrato>; placa: string }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="break-words">
          Extrato de abastecimentos · {formatarPlaca(placa)}
        </CardTitle>
        <CardDescription>
          O frentista lança e o sistema envia para cá. Você só consulta.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {!carga.ok ? (
          <ErroCard secao="o extrato" proibido={carga.proibido} />
        ) : carga.dado.itens.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum abastecimento ainda.</p>
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-border">
              {carga.dado.itens.map((a) => (
                <li key={a.id} className="flex min-h-11 flex-col gap-1 py-3 first:pt-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col">
                      <p className="truncate font-medium text-ink">{a.posto}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatarDataHora(a.ocorridoEm)} · {formatarLitros(a.litros)}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <p className="font-semibold text-ink tabular-nums">
                        {formatarMoeda(a.valor)}
                      </p>
                      <Selo a={a} />
                    </div>
                  </div>
                  <Motivo a={a} resumido />
                </li>
              ))}
            </ul>
            {carga.dado.temMais && (
              <Link
                href={`/campo/postos?pagina=${carga.dado.pagina + 1}`}
                scroll={false}
                className={buttonVariants({ variant: 'outline', className: 'w-full' })}
              >
                Carregar mais
              </Link>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
