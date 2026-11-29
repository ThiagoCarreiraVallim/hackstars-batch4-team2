'use client';

// "Pedidos para autorizar" (Gestor de Frota): autorizar na hora ou recusar com motivo.
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Label,
  toast,
} from '@frota/ui';
import { useState, useTransition } from 'react';
import { ListaErros } from '@/components/cadastro/lista-erros';
import { autorizarEmprestimoAcao, recusarEmprestimoAcao } from '@/lib/emprestimos/acoes';
import type { Emprestimo } from '@/lib/emprestimos/api';
import { CLASSE_TEXTAREA, resumoPedido } from '@/lib/emprestimos/tela';

export function PedidosAutorizar({ pedidos }: { pedidos: Emprestimo[] }) {
  const [recusando, setRecusando] = useState<Emprestimo | null>(null);
  const [motivo, setMotivo] = useState('');
  const [erros, setErros] = useState<string[]>([]);
  const [pendente, iniciar] = useTransition();

  if (!pedidos.length) return null;

  function autorizar(e: Emprestimo) {
    iniciar(async () => {
      const r = await autorizarEmprestimoAcao(e.id);
      if (r.ok) toast.success(`${e.codigo} autorizado.`);
      else toast.error(r.erros.join(' '));
    });
  }

  function recusar() {
    if (!recusando) return;
    iniciar(async () => {
      const r = await recusarEmprestimoAcao(recusando.id, motivo);
      if (!r.ok) {
        setErros(r.erros);
        return;
      }
      toast.success(`${recusando.codigo} recusado.`);
      setRecusando(null);
      setMotivo('');
      setErros([]);
    });
  }

  return (
    <Card className="border-atencao">
      <CardHeader>
        <CardTitle>Pedidos para autorizar</CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="flex flex-col divide-y">
          {pedidos.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="font-medium text-ink">
                  {e.codigo} · {e.veiculo.placa} · {e.departamentoOrigem.nome} →{' '}
                  {e.departamentoDestino.nome}
                </p>
                <p className="text-sm text-muted-foreground">
                  {e.condutor.nome} · {resumoPedido(e)}
                </p>
              </div>
              <div className="flex gap-2">
                <Button disabled={pendente} onClick={() => autorizar(e)}>
                  Autorizar
                </Button>
                <Button
                  variant="outline"
                  disabled={pendente}
                  onClick={() => {
                    setRecusando(e);
                    setErros([]);
                  }}
                >
                  Recusar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
      <Dialog open={recusando !== null} onOpenChange={(aberto) => !aberto && setRecusando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Recusar {recusando?.codigo}</DialogTitle>
            <DialogDescription>O gestor que pediu recebe o motivo pelo WhatsApp.</DialogDescription>
          </DialogHeader>
          <ListaErros erros={erros} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-motivo-recusa">Motivo da recusa</Label>
            <textarea
              id="emp-motivo-recusa"
              rows={3}
              maxLength={500}
              value={motivo}
              onChange={(ev) => setMotivo(ev.target.value)}
              className={CLASSE_TEXTAREA}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRecusando(null)}>
              Voltar
            </Button>
            <Button variant="destructive" disabled={pendente} onClick={recusar}>
              Recusar pedido
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
