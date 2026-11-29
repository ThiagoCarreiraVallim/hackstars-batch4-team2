import type { ArtefatoDe } from '@frota/domain';
import { KpiCard, type KpiDelta } from '@frota/ui';
import { formatarUnidade, formatarVariacao } from '@/lib/assistente/formato';
import { RodapeArtefato, type PropsArtefato } from './moldura';

/** `metric` → KpiCard. A variação fica neutra: subir pode ser bom (km/L) ou ruim (custo). */
export function ArtefatoMetric({
  artefato: a,
  recorte,
  destino,
  acoes,
}: PropsArtefato<ArtefatoDe<'metric'>>) {
  const delta: KpiDelta | undefined = a.change
    ? {
        valor: formatarVariacao(a.change.value, a.change.unit),
        direcao: a.change.value > 0 ? 'sobe' : a.change.value < 0 ? 'desce' : 'estavel',
        tom: 'neutro',
        ...(a.change.label ? { descricao: a.change.label } : {}),
      }
    : undefined;
  return (
    <KpiCard
      rotulo={a.title}
      valor={formatarUnidade(a.value, a.unit)}
      delta={delta}
      destaque={a.change?.label ? `${delta!.valor} ${a.change.label}` : a.subtitle}
      rodape={
        <div className="flex flex-col gap-3">
          {a.compare?.length ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              {a.compare.map((c) => (
                <div key={c.label} className="contents">
                  <dt>{c.label}</dt>
                  <dd className="text-right font-medium text-foreground tabular-nums">
                    {formatarUnidade(c.value, c.unit)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
          <RodapeArtefato recorte={recorte} destino={destino} acoes={acoes} nota={a.note} />
        </div>
      }
    />
  );
}
