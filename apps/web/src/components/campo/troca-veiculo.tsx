'use client';

// Troca de veículo (vSwitch) no cabeçalho do /campo: só com 2+ veículos. A escolha vai para
// o cookie pela Server Action e a página recarrega com o veículo novo.
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { trocarVeiculo } from '@/lib/campo/acoes';

export interface OpcaoVeiculo {
  id: string;
  rotulo: string;
}

export function TrocaVeiculo({ opcoes, atual }: { opcoes: OpcaoVeiculo[]; atual: string }) {
  const router = useRouter();
  const [pendente, iniciar] = useTransition();
  if (opcoes.length < 2) return null;
  return (
    <Select
      value={atual}
      disabled={pendente}
      onValueChange={(id) =>
        iniciar(async () => {
          await trocarVeiculo(id);
          router.refresh();
        })
      }
    >
      <SelectTrigger
        aria-label="Trocar de veículo"
        className="h-11 w-full min-w-0 border-sidebar-border bg-sidebar-accent text-white data-[size=default]:h-11 [&_svg]:text-white"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {opcoes.map((o) => (
          <SelectItem key={o.id} value={o.id} className="min-h-11">
            {o.rotulo}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
