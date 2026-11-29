'use client';

// Grupo de setores (departamentos ativos) com Checkbox do shadcn. Controlado; com `name`,
// manda os marcados no FormData por inputs escondidos (o Checkbox do Radix não é input).
import { Checkbox, Label } from '@frota/ui';
import { useId } from 'react';

export interface OpcaoSetor {
  id: string;
  nome: string;
}

export function alternarSetor(selecionados: readonly string[], id: string, marcado: boolean) {
  const sem = selecionados.filter((s) => s !== id);
  return marcado ? [...sem, id] : sem;
}

export function SetoresCheckbox({
  opcoes,
  selecionados,
  onChange,
  name,
  legenda,
  ajuda,
  erro,
  compacto = false,
}: {
  opcoes: readonly OpcaoSetor[];
  selecionados: readonly string[];
  onChange: (ids: string[]) => void;
  name?: string;
  legenda?: string;
  ajuda?: string;
  erro?: string;
  /** Na tabela dos gestores: em linha, sem borda. */
  compacto?: boolean;
}) {
  const base = useId();
  return (
    <fieldset className="flex flex-col gap-2" aria-invalid={erro ? true : undefined}>
      {legenda && <legend className="text-sm font-semibold text-ink">{legenda}</legend>}
      {opcoes.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum departamento ativo.</p>
      ) : (
        <div className={compacto ? 'flex flex-wrap gap-x-4 gap-y-1' : 'grid gap-2 sm:grid-cols-2'}>
          {opcoes.map((o) => {
            const id = `${base}-${o.id}`;
            const marcado = selecionados.includes(o.id);
            return (
              <div
                key={o.id}
                className={
                  compacto
                    ? 'flex min-h-11 items-center gap-2'
                    : 'flex min-h-11 items-center gap-3 rounded-lg border border-border px-3'
                }
              >
                <Checkbox
                  id={id}
                  checked={marcado}
                  onCheckedChange={(v) => onChange(alternarSetor(selecionados, o.id, v === true))}
                  className="size-5"
                />
                <Label htmlFor={id} className="text-sm font-normal">
                  {o.nome}
                </Label>
                {name && marcado && <input type="hidden" name={name} value={o.id} />}
              </div>
            );
          })}
        </div>
      )}
      {ajuda && <p className="text-sm text-muted-foreground">{ajuda}</p>}
      {erro && <p className="text-sm font-semibold text-critico">{erro}</p>}
    </fieldset>
  );
}
