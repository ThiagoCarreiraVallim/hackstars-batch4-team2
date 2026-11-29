'use client';

// Tela do assistente: conversas à esquerda (sheet no celular) e o chat à direita. Cliente SSE
// próprio (lib/assistente/stream.ts + reducer em estado.ts) sobre o contrato de
// @frota/domain › assistente.ts; a conversa aberta fica na URL (`?conversa=`).
import type { PedidoChat } from '@frota/domain';
import {
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  Skeleton,
} from '@frota/ui';
import { CircleAlertIcon, PanelLeftIcon, PlusIcon, SparklesIcon } from 'lucide-react';
import { useEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import type { ConversaAssistente, ConversaResumo } from '@/lib/assistente/api';
import { rotuloAtalho } from '@/lib/assistente/atalho';
import { comConversaNoTopo, queryComConversa } from '@/lib/assistente/conversas';
import type { NomesRecorte } from '@/lib/assistente/destino';
import {
  ESTADO_INICIAL,
  confirmacaoPendente,
  estadoDoHistorico,
  reduzirChat,
  type AcaoChat,
} from '@/lib/assistente/estado';
import { executarTurno } from '@/lib/assistente/turno';
import { fontesDaConversa } from '@/lib/dashboards/fixar';
import { Compositor } from './compositor';
import { ListaConversas } from './lista-conversas';
import { MensagemChat } from './mensagem';

export interface ChatAssistenteProps {
  conversas: ConversaResumo[];
  erroLista?: string | null;
  /** A conversa da URL, já carregada no servidor. */
  conversa?: ConversaAssistente | null;
  erroConversa?: string | null;
  sugestoes: string[];
  permitidos: readonly string[];
  nomes: NomesRecorte;
}

const MSG_ERRO_CONVERSA = 'Não deu para abrir esta conversa. Tente de novo.';

function novoId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

const semAssinatura = () => () => {};

export function BoasVindas({
  sugestoes,
  onEscolher,
  desligado,
}: {
  sugestoes: string[];
  onEscolher: (texto: string) => void;
  desligado?: boolean;
}) {
  return (
    <div className="flex flex-col items-center gap-5 py-8 text-center md:py-14">
      <span
        aria-hidden="true"
        className="flex size-12 items-center justify-center rounded-full bg-(image:--gradiente-primario) text-primary-foreground"
      >
        <SparklesIcon className="size-6" />
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-lg font-semibold text-ink">Como posso ajudar?</p>
        <p className="max-w-md text-sm text-muted-foreground">
          Pergunte sobre gastos, bloqueios, checklists, metas e veículos. A resposta vem com os
          números em cartões e gráficos.
        </p>
      </div>
      {sugestoes.length > 0 && (
        <ul aria-label="Sugestões" className="grid w-full max-w-xl gap-2 sm:grid-cols-2">
          {sugestoes.map((s) => (
            <li key={s}>
              <Button
                type="button"
                variant="outline"
                disabled={desligado}
                onClick={() => onEscolher(s)}
                className="h-auto min-h-11 w-full justify-start py-2.5 text-left whitespace-normal"
              >
                {s}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CarregandoConversa() {
  return (
    <div aria-busy="true" aria-label="Carregando a conversa" className="flex flex-col gap-4">
      <Skeleton className="ml-auto h-10 w-2/3 rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="ml-auto h-10 w-1/2 rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-xl" />
    </div>
  );
}

export function ChatAssistente({
  conversas: iniciais,
  erroLista = null,
  conversa = null,
  erroConversa: erroInicial = null,
  sugestoes,
  permitidos,
  nomes,
}: ChatAssistenteProps) {
  const [estado, despachar] = useReducer(reduzirChat, conversa, (c) =>
    c ? estadoDoHistorico(c) : ESTADO_INICIAL,
  );
  // o montar_grafico (#134) aponta para um artefato de qualquer resposta da conversa
  const fontes = useMemo(() => fontesDaConversa(estado.mensagens), [estado.mensagens]);
  const [conversas, setConversas] = useState(iniciais);
  const [busca, setBusca] = useState('');
  const [listaAberta, setListaAberta] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erroConversa, setErroConversa] = useState<string | null>(erroInicial);
  const controle = useRef<AbortController | null>(null);
  const fim = useRef<HTMLDivElement>(null);
  const atalho = useSyncExternalStore(
    semAssinatura,
    () => rotuloAtalho(navigator.platform || navigator.userAgent),
    () => rotuloAtalho(undefined),
  );

  // a conversa aberta na URL, sem recarregar a página (F5 e link voltam nela)
  useEffect(() => {
    const alvo = `${window.location.pathname}${queryComConversa(window.location.search, estado.conversaId)}`;
    if (alvo !== `${window.location.pathname}${window.location.search}`) {
      window.history.replaceState(window.history.state, '', alvo);
    }
  }, [estado.conversaId]);

  useEffect(() => {
    fim.current?.scrollIntoView({ block: 'end' });
  }, [estado.mensagens]);

  useEffect(() => () => controle.current?.abort(), []);

  async function atualizarLista() {
    try {
      const res = await fetch('/api/assistente/conversas', { cache: 'no-store' });
      const lista: unknown = res.ok ? await res.json() : null;
      if (Array.isArray(lista)) setConversas(lista as ConversaResumo[]);
    } catch {
      // a lista local (com a conversa nova no topo) segue valendo
    }
  }

  async function rodar(pedido: PedidoChat, pergunta?: string) {
    controle.current?.abort();
    const c = new AbortController();
    controle.current = c;
    const repassar = (acao: AcaoChat) => {
      despachar(acao);
      if (acao.tipo === 'evento' && acao.quadro.evento === 'start') {
        const id = acao.quadro.dados.conversationId;
        setConversas((l) => comConversaNoTopo(l, id, pergunta, new Date()));
      }
    };
    const r = await executarTurno(pedido, repassar, { signal: c.signal });
    if (controle.current === c) controle.current = null;
    if (r.status !== 'cancelado') void atualizarLista();
  }

  function enviar(texto: string) {
    setErroConversa(null);
    despachar({ tipo: 'perguntar', id: novoId(), texto });
    void rodar(
      { ...(estado.conversaId ? { conversaId: estado.conversaId } : {}), mensagem: texto },
      texto,
    );
  }

  function decidir(aprovado: boolean) {
    if (!estado.conversaId || !confirmacaoPendente(estado)) return;
    despachar({ tipo: 'decidir', id: novoId(), aprovado });
    void rodar({ conversaId: estado.conversaId, retomada: { aprovado } });
  }

  function nova() {
    controle.current?.abort();
    setErroConversa(null);
    setListaAberta(false);
    despachar({ tipo: 'carregar', conversa: null });
  }

  async function abrir(id: string) {
    setListaAberta(false);
    if (id === estado.conversaId && !erroConversa) return;
    controle.current?.abort();
    setCarregando(true);
    setErroConversa(null);
    try {
      const res = await fetch(`/api/assistente/conversas/${encodeURIComponent(id)}`, {
        cache: 'no-store',
      });
      const corpo = (await res.json().catch(() => null)) as
        (ConversaAssistente & { message?: string }) | null;
      if (!res.ok || !corpo) throw new Error(corpo?.message || MSG_ERRO_CONVERSA);
      despachar({ tipo: 'carregar', conversa: corpo });
    } catch (erro) {
      setErroConversa(erro instanceof Error && erro.message ? erro.message : MSG_ERRO_CONVERSA);
    } finally {
      setCarregando(false);
    }
  }

  const pendente = confirmacaoPendente(estado);
  const titulo = conversas.find((c) => c.id === estado.conversaId)?.titulo;
  const lista = (
    <ListaConversas
      conversas={conversas}
      ativa={estado.conversaId}
      busca={busca}
      onBusca={setBusca}
      onNova={nova}
      onAbrir={(id) => void abrir(id)}
      erro={erroLista}
    />
  );

  return (
    <div className="flex h-[calc(100dvh-var(--header-height)-2.5rem)] min-h-[30rem] gap-4 lg:h-[calc(100dvh-var(--header-height)-4rem)]">
      <aside
        aria-label="Lista de conversas"
        className="hidden w-72 shrink-0 flex-col rounded-xl border bg-card p-3 md:flex"
      >
        {lista}
      </aside>

      <section
        aria-label="Conversa com o assistente"
        className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card"
      >
        <header className="flex items-center gap-2 border-b px-3 py-2 md:px-5">
          <Sheet open={listaAberta} onOpenChange={setListaAberta}>
            <SheetTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="md:hidden"
                aria-label="Abrir as conversas"
              >
                <PanelLeftIcon aria-hidden="true" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[85vw] max-w-sm gap-3 p-4 pt-12">
              <SheetHeader className="p-0">
                <SheetTitle>Conversas</SheetTitle>
                <SheetDescription className="sr-only">
                  Suas conversas com o assistente
                </SheetDescription>
              </SheetHeader>
              {lista}
            </SheetContent>
          </Sheet>
          <div className="flex min-w-0 flex-1 flex-col">
            <h1 className="text-base font-semibold text-ink">Assistente</h1>
            <p className="truncate text-xs text-muted-foreground">
              {titulo ?? 'Nova conversa'}
              <span className="hidden md:inline"> · atalho {atalho}</span>
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={nova}
            className="md:hidden"
            aria-label="Nova conversa"
          >
            <PlusIcon aria-hidden="true" />
          </Button>
        </header>

        <div className="relative min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-5">
            {carregando ? (
              <CarregandoConversa />
            ) : erroConversa && estado.mensagens.length === 0 ? (
              <div
                role="alert"
                className="flex flex-col items-center gap-3 py-12 text-center text-sm"
              >
                <CircleAlertIcon aria-hidden="true" className="size-6 text-critico" />
                <p className="text-ink">{erroConversa}</p>
                <Button type="button" variant="outline" onClick={nova}>
                  Começar uma nova conversa
                </Button>
              </div>
            ) : estado.mensagens.length === 0 ? (
              <BoasVindas sugestoes={sugestoes} onEscolher={enviar} desligado={estado.enviando} />
            ) : (
              estado.mensagens.map((m) => (
                <MensagemChat
                  key={m.id}
                  mensagem={m}
                  permitidos={permitidos}
                  nomes={nomes}
                  fontes={fontes}
                  ocupado={estado.enviando}
                  onDecidir={decidir}
                />
              ))
            )}
            <div ref={fim} />
          </div>
        </div>

        <div className="border-t px-3 py-3 md:px-6">
          <div className="mx-auto w-full max-w-3xl">
            <Compositor
              enviando={estado.enviando}
              bloqueado={!!pendente || carregando}
              onEnviar={enviar}
              onParar={() => controle.current?.abort()}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
