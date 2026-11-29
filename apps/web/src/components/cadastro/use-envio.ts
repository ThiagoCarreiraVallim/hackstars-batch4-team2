'use client';

// Envio dos formulários do /cadastro com Server Action sem o reset automático do React 19 (que
// apagaria o que a pessoa digitou quando há erro). No sucesso: toast, `onOk` e, se pedido,
// limpa o formulário.
import { toast } from '@frota/ui';
import { startTransition, useActionState, useRef, type FormEvent } from 'react';
import type { EstadoCadastro } from '@/lib/cadastro/acoes';

type Acao = (anterior: EstadoCadastro, form: FormData) => Promise<EstadoCadastro>;

export function useEnvio(
  acao: Acao,
  opcoes: { limpar: boolean; onOk?: (r: EstadoCadastro) => void },
) {
  const ref = useRef<HTMLFormElement>(null);
  const [estado, enviar, pendente] = useActionState<EstadoCadastro, FormData>(
    async (anterior, form) => {
      const r = await acao(anterior, form);
      if (r.ok) {
        if (r.mensagem) toast.success(r.mensagem);
        if (r.aviso) toast.warning(r.aviso);
        if (opcoes.limpar) ref.current?.reset();
        opcoes.onOk?.(r);
      }
      return r;
    },
    { ok: null },
  );
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    startTransition(() => enviar(form));
  }
  return { ref, estado, pendente, onSubmit };
}
