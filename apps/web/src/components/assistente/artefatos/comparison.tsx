import type { ArtefatoDe } from '@frota/domain';
import { KpiCard, type KpiDelta } from '@frota/ui';
import { formatarUnidade, formatarVariacao } from '@/lib/assistente/formato';
import { MolduraArtefato, type PropsArtefato } from './moldura';

/** Variação de `valor` sobre a `base`, em % (base zero ou vazia: sem variação). */
export function variacao(
  valor: number | null,
  base: number | null,
  rotuloBase: string,
): KpiDelta | undefined {
  if (valor === null || base === null || base === 0) return undefined;
  const pct = ((valor - base) / Math.abs(base)) * 100;
  return {
    valor: formatarVariacao(Math.round(pct * 10) / 10, 'percentual'),
    direcao: pct > 0 ? 'sobe' : pct < 0 ? 'desce' : 'estavel',
    tom: 'neutro',
    descricao: `em relação a ${rotuloBase}`,
  };
}

/** `comparison` → um KPI por item; do segundo em diante, a variação sobre o primeiro. */
export function ArtefatoComparison({
  artefato: a,
  recorte,
  destino,
  acoes,
}: PropsArtefato<ArtefatoDe<'comparison'>>) {
  const base = a.items[0];
  return (
    <MolduraArtefato
      titulo={a.title}
      subtitulo={a.subtitle}
      recorte={recorte}
      destino={destino}
      acoes={acoes}
      nota={a.note}
    >
      {a.items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nada para comparar no período.</p>
      ) : (
        <div className="grid gap-3 @container sm:grid-cols-2">
          {a.items.map((item, i) => (
            <KpiCard
              key={`${item.label}-${i}`}
              rotulo={item.label}
              valor={formatarUnidade(item.value, a.unit)}
              delta={i > 0 && base ? variacao(item.value, base.value, base.label) : undefined}
              rodape={item.detail}
              className="bg-muted/40 shadow-none"
            />
          ))}
        </div>
      )}
    </MolduraArtefato>
  );
}
