import type { ConfirmacaoChat } from '@frota/domain';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@frota/ui';
import { CheckIcon, ShieldQuestionIcon, XIcon } from 'lucide-react';

export interface CartaoConfirmacaoProps {
  confirmacao: ConfirmacaoChat;
  decisao?: 'confirmado' | 'cancelado';
  /** Um turno no ar: os botões ficam desligados. */
  ocupado?: boolean;
  onDecidir?: (aprovado: boolean) => void;
}

/**
 * O portão do grafo: a escrita só acontece com o sim da pessoa (R10). "Confirmar" e "Cancelar"
 * retomam a conversa pela API (`retomada.aprovado`).
 */
export function CartaoConfirmacao({
  confirmacao,
  decisao,
  ocupado = false,
  onDecidir,
}: CartaoConfirmacaoProps) {
  return (
    <Card className="gap-3 border-atencao/40" role="group" aria-label="Confirmação pendente">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base text-ink">
          <ShieldQuestionIcon aria-hidden="true" className="size-5 text-atencao" />
          <h3>Confirmar ação</h3>
        </CardTitle>
        <CardDescription>{confirmacao.texto}</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col gap-2">
          {confirmacao.acoes.map((a) => (
            <li key={a.tool_call_id} className="rounded-lg border bg-muted/40 px-3 py-2 text-sm">
              <span className="font-semibold text-ink">{a.titulo}</span>
              <p className="text-muted-foreground">{a.resumo}</p>
            </li>
          ))}
        </ul>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        {decisao ? (
          <Badge variant={decisao === 'confirmado' ? 'ok' : 'neutro'}>
            {decisao === 'confirmado' ? 'Você confirmou' : 'Você cancelou'}
          </Badge>
        ) : (
          <>
            <Button
              type="button"
              disabled={ocupado}
              onClick={() => onDecidir?.(true)}
              className="flex-1 sm:flex-none"
            >
              <CheckIcon aria-hidden="true" />
              Confirmar
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={ocupado}
              onClick={() => onDecidir?.(false)}
              className="flex-1 sm:flex-none"
            >
              <XIcon aria-hidden="true" />
              Cancelar
            </Button>
          </>
        )}
      </CardFooter>
    </Card>
  );
}
