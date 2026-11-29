// "O que melhorou desde que a FrotAI entrou": medidos ao vivo (API) e metas fixas.
import {
  AvisoSimulado,
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@frota/ui';
import type { IndicadoresAntesDepois } from '@/lib/antes-depois/api';
import { RODAPE, linhasAntesDepois, seloSituacao } from '@/lib/antes-depois/linhas';
import { formatarData, formatarDataHora } from '@/lib/formatar';

export function TabelaMelhorias({ indicadores }: { indicadores: IndicadoresAntesDepois }) {
  const { periodoChamados: periodo } = indicadores;
  return (
    <Card>
      <CardHeader>
        <CardTitle>O que melhorou desde que a FrotAI entrou</CardTitle>
        <CardDescription>
          Chamados de {formatarData(periodo.de)} a {formatarData(periodo.ate)} · atualizado{' '}
          {formatarDataHora(indicadores.atualizadoEm)}
        </CardDescription>
        {indicadores.simulado && <AvisoSimulado variante="faixa" className="mt-2" />}
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Indicador</TableHead>
              <TableHead>Antes (papel e planilha)</TableHead>
              <TableHead>Depois (FrotAI)</TableHead>
              <TableHead>Situação</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {linhasAntesDepois(indicadores).map((l) => {
              const selo = seloSituacao(l.situacao, indicadores.simulado);
              return (
                <TableRow key={l.indicador}>
                  <TableCell className="whitespace-normal">{l.indicador}</TableCell>
                  <TableCell className="whitespace-normal text-muted-foreground">
                    {l.antes}
                  </TableCell>
                  <TableCell className="whitespace-normal tabular-nums">
                    {l.situacao === 'medido' ? <strong>{l.depois}</strong> : l.depois}
                  </TableCell>
                  <TableCell>
                    <Badge variant={selo.variante}>{selo.texto}</Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <p className="text-sm text-muted-foreground">{RODAPE}</p>
      </CardContent>
    </Card>
  );
}
