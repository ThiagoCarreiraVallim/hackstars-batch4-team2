'use client';
// Linha da tabela "Capacidade do tanque": o campo do veículo (vazio = usa a do modelo) e o
// botão de salvar só desta linha.
import { Button, Input, TableCell, TableRow, toast } from '@frota/ui';
import { useState, useTransition } from 'react';
import type { ResultadoTanque } from '@/lib/configuracoes/acoes';
import type { TanqueVeiculo } from '@/lib/configuracoes/api';
import { formatarPlaca } from '@/lib/formatar';

export interface TanqueLinhaProps {
  tanque: TanqueVeiculo;
  acao: (veiculoId: string, valor: string) => Promise<ResultadoTanque>;
}

const litros = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

export function TanqueLinha({ tanque, acao }: TanqueLinhaProps) {
  const [valor, setValor] = useState(litros(tanque.capacidadeVeiculoL));
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const id = `tanque-${tanque.veiculoId}`;
  const placa = formatarPlaca(tanque.placa);
  const salvar = () =>
    iniciar(async () => {
      const r = await acao(tanque.veiculoId, valor);
      if (r.ok) {
        setErro(null);
        setValor(litros(r.capacidadeVeiculoL));
        toast.success('Tanque salvo.');
      } else {
        setErro(r.erro);
        toast.error(r.erro);
      }
    });
  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        <strong className="tabular-nums">{placa}</strong>
        <span className="block text-xs text-muted-foreground">
          {tanque.marca} {tanque.modelo}
        </span>
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {tanque.capacidadeModeloL === null ? '—' : litros(tanque.capacidadeModeloL)}
      </TableCell>
      <TableCell>
        <Input
          id={id}
          inputMode="decimal"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="usa a do modelo"
          aria-label={`Tanque de ${placa} (L)`}
          aria-invalid={!!erro}
          className="h-11 w-36 tabular-nums"
        />
        {erro && <span className="block text-xs text-critico">{erro}</span>}
      </TableCell>
      <TableCell className="text-right">
        <Button type="button" variant="outline" onClick={salvar} disabled={pendente}>
          {pendente ? 'Salvando…' : 'Salvar'}
        </Button>
      </TableCell>
    </TableRow>
  );
}
