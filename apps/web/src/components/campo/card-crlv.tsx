// "Documento do veículo (CRLV)" (crlvCard) no Início: pílula Em dia / Vence em breve, a
// tabela placa/exercício/validade, o CRLV digital e o "Baixar CRLV" quando há arquivo.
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
import type { Crlv } from '@/lib/campo/crlv';
import { formatarPlaca } from '@/lib/formatar';
import { DialogCrlv } from './dialog-crlv';

export const TEXTO_SEM_CRLV =
  'A empresa ainda não disponibilizou o CRLV deste veículo. Em caso de fiscalização, fale com a gestão de frota.';

export function CardCrlv({ crlv }: { crlv: Crlv }) {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="flex items-center justify-between gap-2 px-4">
        <CardTitle>Documento do veículo (CRLV)</CardTitle>
        {crlv.liberado ? (
          <Badge variant={crlv.dados.pilula.tom}>{crlv.dados.pilula.rotulo}</Badge>
        ) : (
          <Badge variant="neutro">Não disponível</Badge>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-3 px-4 text-sm">
        {crlv.liberado ? (
          <>
            <dl className="grid grid-cols-3 gap-2">
              {(
                [
                  ['Placa', formatarPlaca(crlv.dados.placa)],
                  ['Exercício', crlv.dados.exercicio],
                  ['Válido até', crlv.dados.validade],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="flex min-w-0 flex-col">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="truncate font-semibold text-ink tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
            {crlv.dados.simulado && <AvisoSimulado texto="documento simulado" />}
            {crlv.dados.url && (
              <a
                href={crlv.dados.url}
                target="_blank"
                rel="noopener"
                className={cn(buttonVariants(), 'w-full')}
              >
                Baixar CRLV
              </a>
            )}
            <DialogCrlv dados={crlv.dados} />
          </>
        ) : (
          <p className="text-muted-foreground">{TEXTO_SEM_CRLV}</p>
        )}
      </CardContent>
    </Card>
  );
}
