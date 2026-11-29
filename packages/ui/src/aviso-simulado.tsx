import { FlaskConicalIcon } from 'lucide-react';
import { Badge } from './components/ui/badge';
import { cn } from './lib/utils';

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
        className={cn(
          'flex items-center gap-2 rounded-lg border border-atencao/20 bg-atencao-suave px-4 py-2 text-sm font-medium text-atencao',
          className,
        )}
      >
        <FlaskConicalIcon aria-hidden="true" className="size-4 shrink-0" />
        {texto}
      </p>
    );
  }
  return (
    <Badge variant="atencao" className={className}>
      <FlaskConicalIcon aria-hidden="true" />
      {texto}
    </Badge>
  );
}
