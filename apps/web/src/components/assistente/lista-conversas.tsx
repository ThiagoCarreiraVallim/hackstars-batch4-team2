import { Button, Input, cn } from '@frota/ui';
import { MessageSquareIcon, PlusIcon, SearchIcon } from 'lucide-react';
import type { ConversaResumo } from '@/lib/assistente/api';
import { filtrarConversas } from '@/lib/assistente/conversas';
import { tempoRelativo } from '@/lib/formatar';

export interface ListaConversasProps {
  conversas: ConversaResumo[];
  ativa?: string;
  busca: string;
  onBusca: (termo: string) => void;
  onNova: () => void;
  onAbrir: (id: string) => void;
  /** A lista não carregou (a conversa segue funcionando). */
  erro?: string | null;
  agora?: Date;
}

/** Conversas da pessoa (mais recente primeiro), com busca e "Nova conversa". */
export function ListaConversas({
  conversas,
  ativa,
  busca,
  onBusca,
  onNova,
  onAbrir,
  erro,
  agora = new Date(),
}: ListaConversasProps) {
  const visiveis = filtrarConversas(conversas, busca);
  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <Button type="button" onClick={onNova} className="w-full">
        <PlusIcon aria-hidden="true" />
        Nova conversa
      </Button>
      <div className="relative">
        <SearchIcon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          value={busca}
          onChange={(e) => onBusca(e.target.value)}
          placeholder="Buscar conversa"
          aria-label="Buscar conversa"
          className="h-11 pl-9"
        />
      </div>
      {erro && (
        <p role="alert" className="text-sm text-critico">
          {erro}
        </p>
      )}
      <nav aria-label="Conversas" className="relative -mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        {visiveis.length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            {busca ? 'Nenhuma conversa com esse nome.' : 'Nenhuma conversa ainda.'}
          </p>
        ) : (
          <ul className="flex flex-col gap-1">
            {visiveis.map((c) => {
              const on = c.id === ativa;
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => onAbrir(c.id)}
                    aria-current={on ? 'true' : undefined}
                    className={cn(
                      'flex min-h-11 w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors',
                      on
                        ? 'bg-accent text-accent-foreground'
                        : 'text-foreground hover:bg-muted focus-visible:bg-muted',
                    )}
                  >
                    <MessageSquareIcon
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate font-medium">{c.titulo}</span>
                      <span className="text-xs text-muted-foreground">
                        {tempoRelativo(new Date(c.atualizadoEm), agora)}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </nav>
    </div>
  );
}
