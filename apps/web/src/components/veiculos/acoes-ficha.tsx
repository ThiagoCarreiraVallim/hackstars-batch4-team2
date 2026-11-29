'use client';

// Ações da ficha do veículo (gestão): editar condutores, enviar e liberar o CRLV e ajustar o
// intervalo de revisão do modelo. Cada diálogo chama uma Server Action (lib/acoes-veiculos.ts)
// que confere a permissão no servidor.
import {
  Button,
  Checkbox,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Input,
  cn,
} from '@frota/ui';
import { useActionState, useMemo, useState } from 'react';
import { ESTADO_INICIAL, type EstadoForm } from '@/lib/estado-form';

type Acao = (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;

function Resultado({ estado }: { estado: EstadoForm }) {
  if (estado.ok === null) return null;
  const erros = Object.values(estado.erros ?? {});
  return (
    <div
      role={estado.ok ? 'status' : 'alert'}
      className={cn(
        'rounded-lg p-3 text-sm',
        estado.ok ? 'bg-ok-suave text-ok' : 'bg-critico-suave text-critico',
      )}
    >
      <p className="font-semibold">{estado.mensagem}</p>
      {erros.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {erros.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface PessoaOpcao {
  id: string;
  nome: string;
}

/** Lista de pessoas ativas com busca, marcação e escolha do principal. */
export function FormCondutores({
  acao,
  pessoas,
  selecionados,
  principal,
}: {
  acao: Acao;
  pessoas: PessoaOpcao[];
  selecionados: string[];
  principal: string | null;
}) {
  const [estado, enviar, pendente] = useActionState(acao, ESTADO_INICIAL);
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState<string[]>(selecionados);
  const [principalId, setPrincipalId] = useState<string | null>(principal);
  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return termo ? pessoas.filter((p) => p.nome.toLowerCase().includes(termo)) : pessoas;
  }, [busca, pessoas]);
  const principalValido = principalId && marcados.includes(principalId) ? principalId : marcados[0];

  const alternar = (id: string, marcar: boolean) =>
    setMarcados((atual) => (marcar ? [...atual, id] : atual.filter((x) => x !== id)));

  return (
    <form action={enviar} className="flex flex-col gap-4">
      {marcados.map((id) => (
        <input key={id} type="hidden" name="condutor_ids" value={id} />
      ))}
      {principalValido && <input type="hidden" name="principal_id" value={principalValido} />}
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Buscar pessoa</span>
        <Input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Nome"
          className="h-11"
        />
      </label>
      <ul
        className="flex max-h-72 flex-col gap-1 overflow-y-auto"
        aria-label="Pessoas ativas da filial"
      >
        {visiveis.length === 0 && (
          <li className="p-3 text-sm text-muted-foreground">Nenhuma pessoa ativa encontrada.</li>
        )}
        {visiveis.map((p) => {
          const marcado = marcados.includes(p.id);
          return (
            <li
              key={p.id}
              className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2"
            >
              <label className="flex flex-1 items-center gap-3">
                <Checkbox
                  checked={marcado}
                  onCheckedChange={(v) => alternar(p.id, v === true)}
                  aria-label={p.nome}
                />
                <span>{p.nome}</span>
              </label>
              {marcado && (
                <button
                  type="button"
                  onClick={() => setPrincipalId(p.id)}
                  aria-pressed={principalValido === p.id}
                  className={cn(
                    'min-h-11 rounded-md px-3 text-xs font-medium',
                    principalValido === p.id ? 'bg-primary text-primary-foreground' : 'bg-muted',
                  )}
                >
                  {principalValido === p.id ? 'principal' : 'tornar principal'}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">
        O checklist é do veículo: qualquer condutor vinculado pode enviar.
      </p>
      <Resultado estado={estado} />
      <Button type="submit" disabled={pendente} className="self-start">
        {pendente ? 'Salvando…' : 'Salvar'}
      </Button>
    </form>
  );
}

export function EditarCondutores(props: Parameters<typeof FormCondutores>[0]) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Editar condutores</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar condutores</DialogTitle>
          <DialogDescription>Pessoas ativas da filial do veículo.</DialogDescription>
        </DialogHeader>
        <FormCondutores {...props} />
      </DialogContent>
    </Dialog>
  );
}

export function FormCrlv({ acao, vencimento }: { acao: Acao; vencimento: string | null }) {
  const [estado, enviar, pendente] = useActionState(acao, ESTADO_INICIAL);
  return (
    <form action={enviar} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Arquivo (PDF, JPEG ou PNG, até 10 MB)</span>
        <Input type="file" name="arquivo" accept="application/pdf,image/jpeg,image/png" required />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Validade</span>
        <Input
          type="date"
          name="vencimento"
          defaultValue={vencimento ?? undefined}
          required
          className="h-11"
        />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Exercício (opcional)</span>
        <Input
          name="exercicio"
          inputMode="numeric"
          maxLength={4}
          placeholder="2026"
          className="h-11"
        />
      </label>
      <Resultado estado={estado} />
      <Button type="submit" disabled={pendente} className="self-start">
        {pendente ? 'Enviando…' : 'Enviar CRLV'}
      </Button>
    </form>
  );
}

export function EnviarCrlv(props: Parameters<typeof FormCrlv>[0]) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline">Enviar CRLV</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Enviar CRLV</DialogTitle>
          <DialogDescription>
            Trocar o arquivo volta o CRLV para &quot;não liberado&quot; ao condutor.
          </DialogDescription>
        </DialogHeader>
        <FormCrlv {...props} />
      </DialogContent>
    </Dialog>
  );
}

export function BotaoLiberarCrlv({ acao, liberado }: { acao: Acao; liberado: boolean }) {
  const [estado, enviar, pendente] = useActionState(acao, ESTADO_INICIAL);
  return (
    <form action={enviar} className="flex flex-col gap-2">
      <Button type="submit" variant={liberado ? 'outline' : 'default'} disabled={pendente}>
        {liberado ? 'Revogar' : 'Liberar para o condutor'}
      </Button>
      <Resultado estado={estado} />
    </form>
  );
}

export function FormIntervalo({ acao, intervaloKm }: { acao: Acao; intervaloKm: number }) {
  const [estado, enviar, pendente] = useActionState(acao, ESTADO_INICIAL);
  return (
    <form action={enviar} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Intervalo entre revisões (km)</span>
        <Input
          name="intervalo_km"
          inputMode="numeric"
          defaultValue={String(intervaloKm)}
          className="h-11 tabular-nums"
        />
      </label>
      <p className="text-sm text-muted-foreground">
        Padrão: 10.000 km. Vale para todos os veículos do modelo.
      </p>
      <Resultado estado={estado} />
      <Button type="submit" disabled={pendente} className="self-start">
        {pendente ? 'Salvando…' : 'Salvar'}
      </Button>
    </form>
  );
}

export function AjustarIntervalo({
  modelo,
  ...props
}: Parameters<typeof FormIntervalo>[0] & { modelo: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="link" className="h-11 px-0">
          Ajustar intervalo deste modelo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Intervalo de revisão · {modelo}</DialogTitle>
          <DialogDescription>A próxima revisão é estimada pelo km/dia real.</DialogDescription>
        </DialogHeader>
        <FormIntervalo {...props} />
      </DialogContent>
    </Dialog>
  );
}

/** Motivo e confirmação da recusa: o checklist deixa de contar e o condutor refaz. */
export function FormRecusarChecklist({ acao, resumo }: { acao: Acao; resumo: string }) {
  const [estado, enviar, pendente] = useActionState(acao, ESTADO_INICIAL);
  if (estado.ok) return <Resultado estado={estado} />;
  return (
    <form action={enviar} className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">{resumo}</p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Motivo (o condutor recebe pelo WhatsApp)</span>
        <textarea
          name="motivo"
          required
          minLength={5}
          maxLength={500}
          rows={3}
          placeholder="Ex.: fotos de outro veículo"
          className="min-h-11 rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm"
        />
      </label>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" name="confirmar" value="sim" required className="size-5" />
        <span>
          Entendo que este checklist deixa de contar e o condutor terá de fazer outro. Se o prazo já
          passou, o cartão volta a ser bloqueado.
        </span>
      </label>
      <Resultado estado={estado} />
      <Button type="submit" variant="destructive" disabled={pendente} className="self-start">
        {pendente ? 'Recusando…' : 'Recusar e pedir novo'}
      </Button>
    </form>
  );
}

export function RecusarChecklist(props: Parameters<typeof FormRecusarChecklist>[0]) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-11">
          Recusar e pedir novo
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Recusar checklist</DialogTitle>
          <DialogDescription>
            O checklist fica no histórico como recusado e a semana do veículo volta a pendente.
          </DialogDescription>
        </DialogHeader>
        <FormRecusarChecklist {...props} />
      </DialogContent>
    </Dialog>
  );
}
