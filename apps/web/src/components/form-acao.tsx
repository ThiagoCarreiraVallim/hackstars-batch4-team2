'use client';

// Formulário ligado a uma Server Action com useActionState: mostra o resultado (sucesso ou
// erros por campo) sem sair da página. Os campos vêm como children (renderizados no servidor).
import { buttonClassName, cx } from '@frota/ui';
import { useActionState, type ReactNode } from 'react';
import { ESTADO_INICIAL, listarErros, type EstadoForm } from '@/lib/estado-form';

export interface FormAcaoProps {
  acao: (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;
  botao: string;
  /** Rótulo de cada campo, para a lista de erros. */
  rotulos: Record<string, string>;
  children: ReactNode;
  className?: string;
}

export function FormAcao({ acao, botao, rotulos, children, className }: FormAcaoProps) {
  const [estado, enviar, pendente] = useActionState(acao, ESTADO_INICIAL);
  const erros = listarErros(estado.erros, rotulos);
  return (
    <form action={enviar} className={cx('flex flex-col gap-4', className)} noValidate>
      {children}
      {estado.ok !== null && (
        <div
          role={estado.ok ? 'status' : 'alert'}
          className={cx(
            'rounded-lg p-3 text-sm',
            estado.ok ? 'bg-sucesso-suave text-sucesso' : 'bg-critico-suave text-critico',
          )}
        >
          <p className="font-semibold">{estado.mensagem}</p>
          {erros.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {erros.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      <button
        type="submit"
        disabled={pendente}
        className={buttonClassName('primary', 'self-start disabled:opacity-60')}
      >
        {pendente ? 'Salvando…' : botao}
      </button>
    </form>
  );
}
