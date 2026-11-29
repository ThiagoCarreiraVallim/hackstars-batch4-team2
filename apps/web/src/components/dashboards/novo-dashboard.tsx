'use client';
// Criar um dashboard vazio pela tela (o assistente também cria, com os widgets propostos).
import { Button, Input, Label, toast } from '@frota/ui';
import { PlusIcon } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useId, useState, useTransition, type FormEvent } from 'react';
import { criarDashboardAcao } from '@/lib/dashboards/acoes';

export function NovoDashboard() {
  const id = useId();
  const router = useRouter();
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();

  function criar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    iniciar(async () => {
      const r = await criarDashboardAcao(nome);
      if (!r.ok) {
        setErro(r.mensagem);
        return;
      }
      toast.success(r.mensagem);
      router.push(`/dashboards/${r.id}`);
    });
  }

  return (
    <form onSubmit={criar} className="flex flex-wrap items-end gap-2">
      <div className="flex min-w-56 flex-1 flex-col gap-2 sm:flex-none">
        <Label htmlFor={`${id}-nome`}>Novo dashboard</Label>
        <Input
          id={`${id}-nome`}
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="Ex.: Semana da filial"
          maxLength={60}
          required
          aria-invalid={!!erro}
          aria-describedby={erro ? `${id}-erro` : undefined}
          className="h-11"
        />
      </div>
      <Button type="submit" disabled={pendente}>
        <PlusIcon aria-hidden="true" />
        Criar
      </Button>
      {erro && (
        <p id={`${id}-erro`} role="alert" className="w-full text-sm text-critico">
          {erro}
        </p>
      )}
    </form>
  );
}
