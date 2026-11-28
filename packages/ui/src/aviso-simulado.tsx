import { cx } from './cx';

export interface AvisoSimuladoProps {
  /** `selo`: rótulo curto; `faixa`: aviso de largura total. */
  variante?: 'selo' | 'faixa';
  texto?: string;
  className?: string;
}

/** Marca de dado simulado (seed da demo). Obrigatória em toda tela com dado de mentira. */
export function AvisoSimulado({
  variante = 'selo',
  texto = 'protótipo · dados simulados',
  className,
}: AvisoSimuladoProps) {
  if (variante === 'faixa') {
    return (
      <p
        role="note"
        className={cx(
          'rounded-lg bg-atencao-suave px-4 py-2 text-sm font-semibold text-atencao',
          className,
        )}
      >
        {texto}
      </p>
    );
  }
  return (
    <span
      className={cx(
        'inline-flex w-fit items-center rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-ink',
        className,
      )}
    >
      {texto}
    </span>
  );
}
