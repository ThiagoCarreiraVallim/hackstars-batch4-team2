'use client';
// Botão "Fixar no painel" de cada cartão do assistente (#107). Clique explícito da pessoa: vai
// direto pela Server Action (sem o portão do agente, que é para o que o modelo pede sozinho).
import { NOME_PAINEL_PADRAO } from '@frota/domain';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@frota/ui';
import { PinIcon } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, useTransition, type FormEvent } from 'react';
import { fixarNoPainelAcao, meusDashboardsAcao } from '@/lib/dashboards/acoes';
import type { ConsultaWidget } from '@/lib/dashboards/api';
import { NOVO_DASHBOARD, entradaDaFixacao } from '@/lib/dashboards/fixar';

export function FixarNoPainel({ consulta }: { consulta: ConsultaWidget }) {
  const id = useId();
  const [aberto, setAberto] = useState(false);
  const [destinos, setDestinos] = useState<{ id: string; nome: string }[] | null>(null);
  const [destino, setDestino] = useState(NOVO_DASHBOARD);
  const [novoNome, setNovoNome] = useState(NOME_PAINEL_PADRAO);
  const [titulo, setTitulo] = useState(consulta.titulo ?? '');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function mudar(v: boolean) {
    setAberto(v);
    setErro(null);
    if (!v || destinos !== null) return;
    iniciar(async () => {
      const r = await meusDashboardsAcao();
      if (!r.ok) {
        setErro(r.mensagem);
        return;
      }
      setDestinos(r.dashboards);
      setDestino(r.dashboards[0]?.id ?? NOVO_DASHBOARD);
    });
  }

  function fixar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await fixarNoPainelAcao(entradaDaFixacao(consulta, { destino, novoNome, titulo }));
      if (!r.ok) {
        setErro(r.mensagem);
        return;
      }
      setAberto(false);
      setDestinos(null);
      toast.success(r.mensagem, {
        description: (
          <Link
            href={`/dashboards/${r.dashboardId}`}
            className="font-semibold text-primary underline"
          >
            Abrir o dashboard
          </Link>
        ),
      });
    });
  }

  return (
    <Dialog open={aberto} onOpenChange={mudar}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9">
          <PinIcon aria-hidden="true" />
          Fixar no painel
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fixar no painel</DialogTitle>
          <DialogDescription>
            O painel guarda a consulta e mostra os dados de agora sempre que você abrir.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={fixar} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-destino`}>Dashboard</Label>
            <Select value={destino} onValueChange={setDestino} disabled={destinos === null}>
              <SelectTrigger id={`${id}-destino`} className="h-11 w-full">
                <SelectValue placeholder="Carregando…" />
              </SelectTrigger>
              <SelectContent>
                {(destinos ?? []).map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    {d.nome}
                  </SelectItem>
                ))}
                <SelectItem value={NOVO_DASHBOARD}>Novo dashboard…</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {destino === NOVO_DASHBOARD && (
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-nome`}>Nome do dashboard novo</Label>
              <Input
                id={`${id}-nome`}
                value={novoNome}
                onChange={(e) => setNovoNome(e.target.value)}
                maxLength={60}
                required
                className="h-11"
              />
            </div>
          )}
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${id}-titulo`}>Título do widget</Label>
            <Input
              id={`${id}-titulo`}
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
              maxLength={80}
              className="h-11"
            />
          </div>
          {erro && (
            <p role="alert" className="text-sm text-critico">
              {erro}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => mudar(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pendente || destinos === null}>
              {pendente ? 'Fixando…' : 'Fixar'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
