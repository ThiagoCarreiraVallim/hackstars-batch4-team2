'use client';

// Botão com o número de evidências do cartão; abre o modal (Dialog) com a tabela e o histórico.
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@frota/ui';
import { PaperclipIcon } from 'lucide-react';
import type { Chamado } from '@/lib/chamados-api/api';
import { EvidenciasConteudo } from './evidencias-conteudo';

export interface ModalEvidenciasProps {
  chamado: Pick<Chamado, 'id' | 'protocolo' | 'evidencias' | 'historico'>;
  /** "<categoria> · <placa> · aberto por <autor> (<canal>)". */
  resumo: string;
}

export function ModalEvidencias({ chamado, resumo }: ModalEvidenciasProps) {
  const total = chamado.evidencias.length;
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          className="px-2 text-muted-foreground"
          aria-label={`Evidências do ${chamado.protocolo}: ${total}`}
        >
          <PaperclipIcon aria-hidden="true" />
          <span className="tabular-nums">{total}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Evidências · {chamado.protocolo}</DialogTitle>
          <DialogDescription>{resumo}</DialogDescription>
        </DialogHeader>
        <EvidenciasConteudo chamado={chamado} />
      </DialogContent>
    </Dialog>
  );
}
