'use client';

import { MAX_MENSAGEM_CHAT } from '@frota/domain';
import { Button, cn } from '@frota/ui';
import { SendHorizontalIcon, SquareIcon } from 'lucide-react';
import { useState, type FormEvent, type KeyboardEvent } from 'react';

export interface CompositorProps {
  enviando: boolean;
  /** Uma confirmação espera resposta: a pergunta nova fica para depois. */
  bloqueado?: boolean;
  onEnviar: (texto: string) => void;
  onParar: () => void;
}

/** Enter envia; Shift+Enter quebra a linha. */
export function teclaEnvia(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'nativeEvent'>): boolean {
  return (
    e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent as { isComposing?: boolean }).isComposing
  );
}

export function Compositor({ enviando, bloqueado = false, onEnviar, onParar }: CompositorProps) {
  const [texto, setTexto] = useState('');
  const pronto = texto.trim().length > 0 && !enviando && !bloqueado;

  const enviar = (e?: FormEvent) => {
    e?.preventDefault();
    if (!pronto) return;
    onEnviar(texto.trim());
    setTexto('');
  };

  return (
    <form onSubmit={enviar} className="flex flex-col gap-1.5">
      <div className="flex items-end gap-2 rounded-xl border border-input bg-card p-1.5 shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <label htmlFor="pergunta-assistente" className="sr-only">
          Pergunte ao assistente
        </label>
        <textarea
          id="pergunta-assistente"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (teclaEnvia(e)) enviar(e);
          }}
          rows={1}
          maxLength={MAX_MENSAGEM_CHAT}
          placeholder={
            bloqueado ? 'Responda a confirmação acima' : 'Pergunte sobre gastos, bloqueios, metas…'
          }
          disabled={bloqueado}
          className={cn(
            'field-sizing-content max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2.5 py-2.5 text-base outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed md:text-sm',
          )}
        />
        {enviando ? (
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onParar}
            aria-label="Parar a resposta"
          >
            <SquareIcon aria-hidden="true" />
          </Button>
        ) : (
          <Button type="submit" size="icon" disabled={!pronto} aria-label="Enviar pergunta">
            <SendHorizontalIcon aria-hidden="true" />
          </Button>
        )}
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        Os números vêm do sistema da frota, com o seu acesso. Confira antes de decidir.
      </p>
    </form>
  );
}
