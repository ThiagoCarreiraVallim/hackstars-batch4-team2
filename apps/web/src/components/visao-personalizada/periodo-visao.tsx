'use client';

// Barra de filtros da visão personalizada: só o período (atalhos e de/até). Os demais filtros
// ficam no painel de filtros da tabela.
import {
  Button,
  FiltroBar,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@frota/ui';
import { rotuloMesLongo, type Atalho } from '@/lib/painel/periodo';

export interface PeriodoVisaoProps {
  periodo: { de: string; ate: string };
  atalhos: Atalho[];
  /** Do mais novo para o mais antigo. */
  meses: string[];
  onChange: (periodo: { de: string; ate: string }) => void;
}

export function PeriodoVisao({ periodo, atalhos, meses, onChange }: PeriodoVisaoProps) {
  return (
    <FiltroBar comPeriodo={false}>
      <div className="flex flex-col gap-1.5" role="group" aria-label="Período">
        <span className="text-xs font-medium text-muted-foreground">Período</span>
        <div className="flex flex-wrap items-end gap-1.5">
          {atalhos.map((a) => {
            const ativo = a.de === periodo.de && a.ate === periodo.ate;
            return (
              <Button
                key={a.id}
                type="button"
                variant={ativo ? 'default' : 'outline'}
                aria-pressed={ativo}
                className="rounded-full px-4"
                onClick={() => onChange({ de: a.de, ate: a.ate })}
              >
                {a.rotulo}
              </Button>
            );
          })}
          <MesSelect
            id="visao-de"
            rotulo="De"
            valor={periodo.de}
            meses={meses}
            onChange={(de) => onChange({ de, ate: de > periodo.ate ? de : periodo.ate })}
          />
          <MesSelect
            id="visao-ate"
            rotulo="Até"
            valor={periodo.ate}
            meses={meses}
            onChange={(ate) => onChange({ ate, de: ate < periodo.de ? ate : periodo.de })}
          />
        </div>
      </div>
    </FiltroBar>
  );
}

function MesSelect({
  id,
  rotulo,
  valor,
  meses,
  onChange,
}: {
  id: string;
  rotulo: string;
  valor: string;
  meses: string[];
  onChange: (mes: string) => void;
}) {
  const opcoes = meses.includes(valor) ? meses : [valor, ...meses];
  return (
    <div className="flex min-w-36 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {rotulo}
      </Label>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-11 w-full data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          {opcoes.map((m) => (
            <SelectItem key={m} value={m}>
              {rotuloMesLongo(m)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
