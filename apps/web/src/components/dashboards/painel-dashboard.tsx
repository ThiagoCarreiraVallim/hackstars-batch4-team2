'use client';
// Tela de um dashboard (#107): cabeçalho com o período da tela e as ações, e a grade. Os dados
// vêm do servidor ao abrir; "Atualizar" pede de novo (sem polling). Quem não é dono só vê.
import { ROLE_LABELS } from '@frota/auth';
import { PAPEIS_DASHBOARD, type DadosWidget, type PapelDashboard } from '@frota/domain';
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  EstadoVazio,
  Input,
  Label,
  PaginaCabecalho,
  buttonVariants,
  cn,
  toast,
} from '@frota/ui';
import { CheckIcon, EllipsisIcon, LayoutGridIcon, RefreshCwIcon, SparklesIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type FormEvent } from 'react';
import type { NomesRecorte } from '@/lib/assistente/destino';
import { apagarDashboardAcao, atualizarDashboardAcao } from '@/lib/dashboards/acoes';
import type { Dashboard } from '@/lib/dashboards/api';
import { GradeDashboard } from './grade-dashboard';

export interface ChipPeriodo {
  valor: string;
  rotulo: string;
  href: string;
  atual: boolean;
}

export interface PainelDashboardProps {
  dashboard: Dashboard;
  dados: readonly DadosWidget[] | null;
  erroDados: string | null;
  /** "Dados de agora · atualizado às 14:05". */
  atualizacao: string | null;
  periodos: ChipPeriodo[];
  permitidos: readonly string[];
  nomes: NomesRecorte;
}

type Dialogo = 'renomear' | 'compartilhar' | 'apagar' | null;

export function textoCompartilhado(papeis: readonly string[]): string | null {
  if (!papeis.length) return null;
  const nomes = papeis.map((p) => ROLE_LABELS[p as PapelDashboard] ?? p);
  return `Compartilhado com ${nomes.join(', ')}`;
}

export function PainelDashboard({
  dashboard: d,
  dados,
  erroDados,
  atualizacao,
  periodos,
  permitidos,
  nomes,
}: PainelDashboardProps) {
  const id = useId();
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [dialogo, setDialogo] = useState<Dialogo>(null);
  const [nome, setNome] = useState(d.nome);
  const [papeis, setPapeis] = useState<PapelDashboard[]>(d.compartilhadoCom);
  const [atualizando, iniciarAtualizacao] = useTransition();
  const [salvando, iniciar] = useTransition();

  const subtitulo = [
    atualizacao,
    d.proprio ? textoCompartilhado(d.compartilhadoCom) : 'Compartilhado com você · só leitura',
  ]
    .filter(Boolean)
    .join(' · ');

  function enviar(
    e: FormEvent,
    acao: () => Promise<{ ok: boolean; mensagem: string }>,
    depois?: () => void,
  ) {
    e.preventDefault();
    iniciar(async () => {
      const r = await acao();
      if (!r.ok) {
        toast.error(r.mensagem);
        return;
      }
      toast.success(r.mensagem);
      setDialogo(null);
      if (depois) depois();
      else router.refresh();
    });
  }

  return (
    <>
      <PaginaCabecalho
        titulo={d.nome}
        subtitulo={subtitulo || undefined}
        acoes={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={atualizando}
              onClick={() => iniciarAtualizacao(() => router.refresh())}
            >
              <RefreshCwIcon aria-hidden="true" className={cn(atualizando && 'animate-spin')} />
              {atualizando ? 'Atualizando…' : 'Atualizar'}
            </Button>
            {d.proprio && d.widgets.length > 0 && (
              <Button
                type="button"
                variant={editando ? 'default' : 'outline'}
                aria-pressed={editando}
                onClick={() => setEditando((v) => !v)}
              >
                {editando ? (
                  <CheckIcon aria-hidden="true" />
                ) : (
                  <LayoutGridIcon aria-hidden="true" />
                )}
                {editando ? 'Concluir' : 'Editar grade'}
              </Button>
            )}
            {d.proprio && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label="Mais ações"
                    className="size-11"
                  >
                    <EllipsisIcon aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => setDialogo('renomear')}>
                    Renomear
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setDialogo('compartilhar')}>
                    Compartilhar
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" onSelect={() => setDialogo('apagar')}>
                    Apagar
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </>
        }
      />

      <nav aria-label="Período dos widgets" className="flex flex-wrap gap-2">
        {periodos.map((p) => (
          <Link
            key={p.valor}
            href={p.href}
            aria-current={p.atual ? 'page' : undefined}
            className={cn(buttonVariants({ variant: p.atual ? 'default' : 'outline' }), 'h-11')}
          >
            {p.rotulo}
          </Link>
        ))}
      </nav>

      {erroDados && (
        <p role="alert" className="rounded-lg bg-critico-suave px-4 py-3 text-sm text-critico">
          {erroDados}
        </p>
      )}

      {d.widgets.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum widget ainda"
          descricao="No assistente, use “Fixar no painel” num cartão ou peça “monta um dashboard de…”."
          acao={
            <Link href="/assistente" className={cn(buttonVariants(), 'h-11')}>
              <SparklesIcon aria-hidden="true" />
              Abrir o assistente
            </Link>
          }
        />
      ) : (
        <GradeDashboard
          key={`${d.atualizadoEm}:${d.widgets.length}`}
          dashboardId={d.id}
          widgets={d.widgets}
          dados={dados}
          permitidos={permitidos}
          nomes={nomes}
          editando={editando}
          proprio={d.proprio}
        />
      )}

      <Dialog open={dialogo === 'renomear'} onOpenChange={(v) => setDialogo(v ? 'renomear' : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Renomear dashboard</DialogTitle>
            <DialogDescription>O nome é único entre os seus dashboards.</DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => enviar(e, () => atualizarDashboardAcao({ id: d.id, nome }))}
          >
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-nome`}>Nome</Label>
              <Input
                id={`${id}-nome`}
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                maxLength={60}
                required
                className="h-11"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogo(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialogo === 'compartilhar'}
        onOpenChange={(v) => setDialogo(v ? 'compartilhar' : null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Compartilhar</DialogTitle>
            <DialogDescription>
              Quem tem o papel vê este dashboard, só para leitura e só com os dados da própria área.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) =>
              enviar(e, () => atualizarDashboardAcao({ id: d.id, compartilhadoCom: papeis }))
            }
          >
            <fieldset className="flex flex-col gap-1">
              <legend className="sr-only">Papéis</legend>
              {PAPEIS_DASHBOARD.map((p) => (
                <Label key={p} className="flex min-h-11 items-center gap-3 font-normal">
                  <Checkbox
                    checked={papeis.includes(p)}
                    onCheckedChange={(v) =>
                      setPapeis((atual) => (v ? [...atual, p] : atual.filter((x) => x !== p)))
                    }
                  />
                  {ROLE_LABELS[p]}
                </Label>
              ))}
            </fieldset>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogo(null)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                Salvar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogo === 'apagar'} onOpenChange={(v) => setDialogo(v ? 'apagar' : null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Apagar “{d.nome}”?</DialogTitle>
            <DialogDescription>
              Os widgets somem junto. Os dados continuam no sistema; só o painel é apagado.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={(e) =>
              enviar(
                e,
                () => apagarDashboardAcao(d.id),
                () => router.push('/dashboards'),
              )
            }
          >
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogo(null)}>
                Cancelar
              </Button>
              <Button type="submit" variant="destructive" disabled={salvando}>
                Apagar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
