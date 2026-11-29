'use client';

// Passo 3: perguntas Sim/Não do modelo (abrem chamado quando a resposta é o problema) e os
// itens OK/NOK em "Outros itens", fechado por padrão.
import { ToggleGroup, ToggleGroupItem, cn } from '@frota/ui';
import type { ModeloCampo } from '@/lib/campo/checklist/api';
import { avisoChamado, type SimNao } from '@/lib/campo/checklist/rascunho';

export interface PerguntasProps {
  perguntas: ModeloCampo['perguntas'];
  itens: ModeloCampo['itens'];
  respostas: Record<string, SimNao>;
  itensNok: string[];
  /** campo → mensagem (ex.: pergunta_luz_alerta → "Responda: ..."). */
  erros?: Record<string, string>;
  onResponder: (codigo: string, valor: SimNao) => void;
  onAlternarItem: (codigo: string) => void;
}

export function Perguntas({
  perguntas,
  itens,
  respostas,
  itensNok,
  erros = {},
  onResponder,
  onAlternarItem,
}: PerguntasProps) {
  const blocos = [...new Set(itens.map((i) => i.bloco))];
  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-3">
        {perguntas.map((p) => {
          const aviso = avisoChamado(p, respostas[p.codigo]);
          const erro = erros[`pergunta_${p.codigo}`];
          return (
            <li key={p.codigo} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
              <span id={`p-${p.codigo}`} className="font-medium text-ink">
                {p.rotulo}
              </span>
              <ToggleGroup
                type="single"
                variant="outline"
                aria-labelledby={`p-${p.codigo}`}
                value={respostas[p.codigo] ?? ''}
                onValueChange={(v) => v && onResponder(p.codigo, v as SimNao)}
                className="grid w-full grid-cols-2"
              >
                <ToggleGroupItem value="sim" className="h-11">
                  Sim
                </ToggleGroupItem>
                <ToggleGroupItem value="nao" className="h-11">
                  Não
                </ToggleGroupItem>
              </ToggleGroup>
              {aviso && (
                <p className="rounded-lg bg-atencao-suave p-2 text-sm text-atencao">{aviso}</p>
              )}
              {erro && (
                <p role="alert" className="text-sm text-critico">
                  {erro}
                </p>
              )}
            </li>
          );
        })}
      </ul>

      {itens.length > 0 && (
        <details className="rounded-xl border bg-card p-3">
          <summary className="flex min-h-11 cursor-pointer items-center font-medium text-ink">
            Outros itens {itensNok.length > 0 && `(${itensNok.length} com problema)`}
          </summary>
          <p className="mb-2 text-sm text-muted-foreground">
            Algum item com problema? Toque só no que tiver problema. O resto fica OK.
          </p>
          {blocos.map((b) => (
            <div key={b} className="mb-3">
              <h3 className="mb-1 text-xs font-semibold text-muted-foreground uppercase">{b}</h3>
              <ul className="grid grid-cols-2 gap-2">
                {itens
                  .filter((i) => i.bloco === b)
                  .map((i) => {
                    const ruim = itensNok.includes(i.codigo);
                    return (
                      <li key={i.codigo}>
                        <button
                          type="button"
                          aria-pressed={ruim}
                          onClick={() => onAlternarItem(i.codigo)}
                          className={cn(
                            'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm',
                            ruim
                              ? 'border-critico bg-critico-suave font-semibold text-critico'
                              : 'bg-card',
                          )}
                        >
                          {i.rotulo}
                          <span
                            className={cn('text-xs font-bold', ruim ? 'text-critico' : 'text-ok')}
                          >
                            {ruim ? 'Problema' : 'OK'}
                          </span>
                        </button>
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </details>
      )}
    </div>
  );
}
