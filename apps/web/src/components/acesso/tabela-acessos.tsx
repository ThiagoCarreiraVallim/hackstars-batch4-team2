'use client';

// "Pessoas e senhas" (protótipo pessoasRows/modalReset): lista as pessoas da área com o
// acesso de cada uma e reseta a senha com confirmação. A senha temporária fica só no estado
// deste componente (nunca em URL, cookie, localStorage ou log).
import { ROLE_LABELS } from '@frota/auth';
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { resetarSenha } from '@/lib/acesso/acoes';
import type { Acesso, ResultadoReset, SituacaoAcesso } from '@/lib/acesso/api';
import { DialogSenhaTemporaria } from './dialog-senha-temporaria';

export const BADGE_ACESSO: Record<
  SituacaoAcesso,
  { rotulo: string; variant: 'ok' | 'atencao' | 'critico' | 'neutro' }
> = {
  ativo: { rotulo: 'Ativo', variant: 'ok' },
  aguardando_nova_senha: { rotulo: 'Aguardando nova senha', variant: 'atencao' },
  bloqueado: { rotulo: 'Bloqueado', variant: 'critico' },
  sem_acesso: { rotulo: 'Sem acesso', variant: 'neutro' },
};

export function textoConfirmacao(nome: string, ehGestorFilial: boolean): string {
  const pergunta = `Gerar uma senha temporária para ${nome}? A senha atual deixa de valer.`;
  return ehGestorFilial
    ? pergunta
    : `Atenção: o reset de senha é tarefa do gestor da filial. Se continuar, a ação fica registrada em seu nome. ${pergunta}`;
}

export function TabelaAcessos({
  itens,
  ehGestorFilial,
}: {
  itens: Acesso[];
  ehGestorFilial: boolean;
}) {
  const router = useRouter();
  const [confirmando, setConfirmando] = useState<Acesso | null>(null);
  const [resultado, setResultado] = useState<{ nome: string; dados: ResultadoReset } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function confirmar() {
    const alvo = confirmando;
    if (!alvo) return;
    iniciar(async () => {
      const r = await resetarSenha(alvo.pessoaId);
      setConfirmando(null);
      if (r.ok) {
        setErro(null);
        setResultado({ nome: alvo.nome, dados: r.resultado });
      } else {
        setErro(r.mensagem);
      }
    });
  }

  function fechar() {
    setResultado(null);
    router.refresh();
  }

  return (
    <>
      {erro && (
        <p
          role="alert"
          className="rounded-lg border border-critico/30 bg-critico-suave p-3 text-sm text-critico"
        >
          {erro}
        </p>
      )}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Pessoa</TableHead>
            <TableHead>Nível</TableHead>
            <TableHead>Celular</TableHead>
            <TableHead>Acesso</TableHead>
            <TableHead className="text-right">Ação</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {itens.map((p) => {
            const badge = BADGE_ACESSO[p.situacao];
            return (
              <TableRow key={p.pessoaId}>
                <TableCell>
                  <div className="font-medium">{p.nome}</div>
                  {p.departamento && (
                    <div className="text-xs text-muted-foreground">{p.departamento}</div>
                  )}
                </TableCell>
                <TableCell>{ROLE_LABELS[p.papel]}</TableCell>
                <TableCell className="tabular-nums">{p.telefones.join(', ') || '—'}</TableCell>
                <TableCell>
                  <Badge variant={badge.variant}>{badge.rotulo}</Badge>
                </TableCell>
                <TableCell className="text-right">
                  {p.voce ? (
                    <span className="text-sm text-muted-foreground">você</span>
                  ) : (
                    <Button variant="outline" onClick={() => setConfirmando(p)}>
                      {p.situacao === 'sem_acesso' ? 'Gerar acesso' : 'Resetar senha'}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      <Dialog
        open={confirmando !== null}
        onOpenChange={(aberto) => !aberto && setConfirmando(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmando?.situacao === 'sem_acesso' ? 'Gerar acesso' : 'Resetar senha'}
            </DialogTitle>
            <DialogDescription>
              {confirmando ? textoConfirmacao(confirmando.nome, ehGestorFilial) : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmando(null)} disabled={pendente}>
              Cancelar
            </Button>
            <Button onClick={confirmar} disabled={pendente}>
              {pendente ? 'Gerando…' : 'Gerar senha temporária'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DialogSenhaTemporaria
        nome={resultado?.nome ?? ''}
        resultado={resultado?.dados ?? null}
        onFechar={fechar}
      />
    </>
  );
}
