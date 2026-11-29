import { cn } from '@frota/ui';
import { CircleAlertIcon, SparklesIcon } from 'lucide-react';
import { Fragment } from 'react';
import type { NomesRecorte } from '@/lib/assistente/destino';
import { consultaDoCartao } from '@/lib/dashboards/fixar';
import { textoDaMensagem, type MensagemTela } from '@/lib/assistente/estado';
import { textoConsultando } from '@/lib/assistente/sugestoes';
import { blocosDoTexto, type Trecho } from '@/lib/assistente/texto';
import { FixarNoPainel } from '../dashboards/fixar-no-painel';
import { Artefato } from './artefatos/artefato';
import { CartaoConfirmacao } from './confirmacao';
import { PlanoPassos } from './plano';

function Trechos({ trechos }: { trechos: Trecho[] }) {
  return trechos.map((t, i) =>
    t.negrito ? (
      <strong key={i} className="font-semibold text-ink">
        {t.texto}
      </strong>
    ) : (
      <Fragment key={i}>{t.texto}</Fragment>
    ),
  );
}

/** Texto da resposta com o markdown mínimo (parágrafo, lista, negrito), sem HTML do modelo. */
export function TextoResposta({ texto }: { texto: string }) {
  return (
    <div className="flex flex-col gap-2 leading-relaxed">
      {blocosDoTexto(texto).map((b, i) => {
        if (b.tipo === 'paragrafo')
          return (
            <p key={i}>
              {b.linhas.map((l, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  <Trechos trechos={l} />
                </Fragment>
              ))}
            </p>
          );
        const Lista = b.ordenada ? 'ol' : 'ul';
        return (
          <Lista
            key={i}
            className={cn('flex flex-col gap-1 pl-5', b.ordenada ? 'list-decimal' : 'list-disc')}
          >
            {b.itens.map((item, j) => (
              <li key={j}>
                <Trechos trechos={item} />
              </li>
            ))}
          </Lista>
        );
      })}
    </div>
  );
}

/** "Pensando…" com três pontos (sem animação para quem pediu menos movimento). */
export function Pensando({ texto }: { texto: string }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <span aria-hidden="true" className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-1.5 animate-bounce rounded-full bg-primary motion-reduce:animate-none"
            style={{ animationDelay: `${i * 150}ms` }}
          />
        ))}
      </span>
      {texto}
    </p>
  );
}

export interface MensagemChatProps {
  mensagem: MensagemTela;
  permitidos: readonly string[];
  nomes: NomesRecorte;
  /** Algum turno no ar (desliga os botões da confirmação). */
  ocupado?: boolean;
  onDecidir?: (aprovado: boolean) => void;
}

export function MensagemChat({
  mensagem: m,
  permitidos,
  nomes,
  ocupado,
  onDecidir,
}: MensagemChatProps) {
  const texto = textoDaMensagem(m);
  if (m.papel === 'usuario') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-primary px-4 py-2.5 whitespace-pre-wrap text-primary-foreground">
          <span className="sr-only">Você: </span>
          {texto}
        </div>
      </div>
    );
  }
  const consultando = m.emCurso && !texto && !m.confirmacao;
  const ultimaFerramenta = m.ferramentas.at(-1)?.nome;
  return (
    <div className="flex gap-3">
      <span
        aria-hidden="true"
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-(image:--gradiente-primario) text-primary-foreground"
      >
        <SparklesIcon className="size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <span className="sr-only">Assistente:</span>
        {m.plano && <PlanoPassos passos={m.plano} />}
        <div aria-live="polite" aria-busy={m.emCurso} className="text-foreground">
          {texto && <TextoResposta texto={texto} />}
        </div>
        {consultando && (
          <Pensando texto={ultimaFerramenta ? textoConsultando(ultimaFerramenta) : 'Pensando…'} />
        )}
        {m.artefatos.map((a) => {
          const chamada = m.ferramentas.find((f) => f.id === a.toolCallId);
          const consulta = consultaDoCartao(a, chamada);
          return (
            <Artefato
              key={a.toolCallId}
              artefato={a}
              chamada={chamada}
              permitidos={permitidos}
              nomes={nomes}
              acoes={consulta && !m.emCurso ? <FixarNoPainel consulta={consulta} /> : undefined}
            />
          );
        })}
        {m.confirmacao && (
          <CartaoConfirmacao
            confirmacao={m.confirmacao}
            decisao={m.decisao}
            ocupado={ocupado || m.emCurso}
            onDecidir={onDecidir}
          />
        )}
        {m.erro && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-critico/30 bg-critico-suave px-3 py-2 text-sm text-critico"
          >
            <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {m.erro}
          </p>
        )}
      </div>
    </div>
  );
}
