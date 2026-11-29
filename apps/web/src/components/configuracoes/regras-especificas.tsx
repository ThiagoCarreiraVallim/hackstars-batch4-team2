// "Regras específicas": regras por filial ou por veículo que já existem (só leitura nesta
// tela; a API aceita criar e editar).
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@frota/ui';
import type { Regra } from '@/lib/configuracoes/api';
import { COMBUSTIVEIS_FAIXA, ROTULO_COMBUSTIVEL } from '@/lib/configuracoes/formulario';

const ROTULO_ESCOPO = { geral: 'Geral', filial: 'Filial', veiculo: 'Veículo' } as const;

export function faixasTexto(r: Pick<Regra, 'faixasKmL'>): string {
  const partes = COMBUSTIVEIS_FAIXA.flatMap((c) => {
    const f = r.faixasKmL[c];
    return f ? [`${ROTULO_COMBUSTIVEL[c]} ${f.min}–${f.max}`] : [];
  });
  return partes.length ? partes.join(' · ') : '—';
}

export function RegrasEspecificas({
  regras,
  nomeAlvo,
}: {
  regras: Regra[];
  /** Nome da filial ou placa do veículo, quando a tela conhece. */
  nomeAlvo?: (r: Regra) => string | undefined;
}) {
  if (regras.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">Nenhuma filial ou veículo com regra própria.</p>
    );
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Vale para</TableHead>
          <TableHead>Janela</TableHead>
          <TableHead className="text-right">Intervalo (min)</TableHead>
          <TableHead className="text-right">Máx. por dia</TableHead>
          <TableHead>km/l</TableHead>
          <TableHead className="text-right">Versão</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {regras.map((r) => (
          <TableRow key={r.id}>
            <TableCell>
              {ROTULO_ESCOPO[r.escopo]}
              {nomeAlvo?.(r) && (
                <span className="block text-xs text-muted-foreground">{nomeAlvo(r)}</span>
              )}
            </TableCell>
            <TableCell className="tabular-nums">
              {r.horaInicio}–{r.horaFim}
            </TableCell>
            <TableCell className="text-right tabular-nums">{r.intervaloMinimoMin}</TableCell>
            <TableCell className="text-right tabular-nums">{r.maxPorDia}</TableCell>
            <TableCell className="whitespace-normal">{faixasTexto(r)}</TableCell>
            <TableCell className="text-right tabular-nums">{r.versao}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
