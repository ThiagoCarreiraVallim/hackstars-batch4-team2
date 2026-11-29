import { cx } from './cx';

export type Origem =
  'prime' | 'mobi7' | 'sigasul' | 'manual' | 'ia' | 'checklist' | 'fatura' | 'xml';

const ORIGENS: Record<Origem, { rotulo: string; icone: string; classe: string }> = {
  prime: { rotulo: 'Prime API', icone: '⚡', classe: 'border-info text-info' },
  mobi7: { rotulo: 'CSV Mobi7', icone: '▤', classe: 'border-primary text-primary' },
  sigasul: { rotulo: 'CSV SigaSul', icone: '▤', classe: 'border-primary text-primary' },
  manual: { rotulo: 'Manual', icone: '✎', classe: 'border-border text-muted-foreground' },
  ia: { rotulo: 'Sugestão IA', icone: '✦', classe: 'border-dashed border-ia text-ia' },
  checklist: { rotulo: 'Checklist', icone: '✓', classe: 'border-sucesso text-sucesso' },
  fatura: { rotulo: 'Fatura PDF', icone: '▧', classe: 'border-border text-muted-foreground' },
  xml: { rotulo: 'NF-e XML', icone: '⟨⟩', classe: 'border-sucesso text-sucesso' },
};

export const ORIGEM_ROTULOS: Record<Origem, string> = Object.fromEntries(
  Object.entries(ORIGENS).map(([k, v]) => [k, v.rotulo]),
) as Record<Origem, string>;

export interface OrigemBadgeProps {
  origem: Origem;
  /** Atualidade do dado, ex.: "há 12 min" ou "hoje 06:00" (F01). */
  atualizado?: string;
  className?: string;
}

/** Selo de origem do dado: de onde veio e quando (F01, F02). */
export function OrigemBadge({ origem, atualizado, className }: OrigemBadgeProps) {
  const o = ORIGENS[origem];
  return (
    <span
      className={cx(
        'inline-flex w-fit items-center gap-1 rounded-full border bg-white px-2 py-0.5 text-xs font-semibold whitespace-nowrap',
        o.classe,
        className,
      )}
    >
      <span aria-hidden="true">{o.icone}</span>
      {o.rotulo}
      {atualizado && <span className="font-normal">· {atualizado}</span>}
    </span>
  );
}
