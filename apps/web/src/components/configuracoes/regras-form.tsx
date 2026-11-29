'use client';
// "Regras de abastecimento" (regra geral vigente): janela no horário de Cuiabá, intervalo,
// máximo por dia e faixas de km/l. Salva pela Server Action (PATCH na API, versão sobe).
import { Button, Input, Label, toast } from '@frota/ui';
import { useActionState, type ComponentProps } from 'react';
import { rodapeVersao } from '@/lib/configuracoes/apresentacao';
import type { Regra } from '@/lib/configuracoes/api';
import { COMBUSTIVEIS_FAIXA, ROTULO_COMBUSTIVEL } from '@/lib/configuracoes/formulario';
import { ESTADO_INICIAL, type EstadoForm } from '@/lib/estado-form';

export interface RegrasFormProps {
  regra: Regra;
  acao: (anterior: EstadoForm, form: FormData) => Promise<EstadoForm>;
}

function Campo({
  id,
  rotulo,
  erro,
  ...input
}: { id: string; rotulo: string; erro?: string } & ComponentProps<typeof Input>) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <Input
        id={id}
        name={id}
        className="h-11 tabular-nums"
        aria-invalid={!!erro}
        aria-describedby={erro ? `${id}-erro` : undefined}
        {...input}
      />
      {erro && (
        <span id={`${id}-erro`} className="text-xs text-critico">
          {erro}
        </span>
      )}
    </div>
  );
}

const decimal = (n: number | undefined) => (n === undefined ? '' : String(n).replace('.', ','));

export function RegrasForm({ regra, acao }: RegrasFormProps) {
  const [estado, enviar, pendente] = useActionState(
    async (anterior: EstadoForm, form: FormData) => {
      const r = await acao(anterior, form);
      if (r.ok) toast.success(r.mensagem ?? 'Regras salvas.');
      return r;
    },
    ESTADO_INICIAL,
  );
  const erros = estado.erros ?? {};
  return (
    <form action={enviar} className="flex flex-col gap-5" noValidate>
      <input type="hidden" name="regra_id" value={regra.id} />
      {estado.ok === false && estado.mensagem && (
        <p
          role="alert"
          className="rounded-lg bg-critico-suave px-4 py-3 text-sm font-semibold text-critico"
        >
          {estado.mensagem}
        </p>
      )}
      <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <legend className="mb-2 text-sm font-semibold text-ink">
          Quando pode abastecer (horário de Cuiabá)
        </legend>
        <Campo
          id="hora_inicio"
          rotulo="Abre às"
          type="time"
          defaultValue={regra.horaInicio}
          erro={erros.hora_inicio}
        />
        <Campo
          id="hora_fim"
          rotulo="Fecha às"
          type="time"
          defaultValue={regra.horaFim}
          erro={erros.hora_fim}
        />
        <Campo
          id="intervalo_minimo_min"
          rotulo="Intervalo mínimo (min)"
          inputMode="numeric"
          defaultValue={String(regra.intervaloMinimoMin)}
          erro={erros.intervalo_minimo_min}
        />
        <Campo
          id="max_por_dia"
          rotulo="Máximo por dia"
          inputMode="numeric"
          defaultValue={String(regra.maxPorDia)}
          erro={erros.max_por_dia}
        />
      </fieldset>
      <fieldset className="grid gap-4 md:grid-cols-3">
        <legend className="mb-2 text-sm font-semibold text-ink">Média esperada (km/l)</legend>
        {COMBUSTIVEIS_FAIXA.map((c) => (
          <div key={c} className="grid grid-cols-2 gap-2">
            <Campo
              id={`${c}_min`}
              rotulo={`${ROTULO_COMBUSTIVEL[c]} · mínimo`}
              inputMode="decimal"
              defaultValue={decimal(regra.faixasKmL[c]?.min)}
              erro={erros[`${c}_min`]}
            />
            <Campo
              id={`${c}_max`}
              rotulo="máximo"
              inputMode="decimal"
              defaultValue={decimal(regra.faixasKmL[c]?.max)}
              erro={erros[`${c}_max`]}
            />
          </div>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{rodapeVersao(regra)}</p>
        <Button type="submit" disabled={pendente}>
          {pendente ? 'Salvando…' : 'Salvar regras'}
        </Button>
      </div>
    </form>
  );
}
