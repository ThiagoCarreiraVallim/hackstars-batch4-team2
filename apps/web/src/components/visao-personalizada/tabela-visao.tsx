// Tabela dinâmica: números à direita com `tabular-nums`, linha e coluna "Total" em negrito.
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@frota/ui';
import { ROTULOS_DIMENSAO_VISAO, type ConfigVisao } from '@/lib/visao-personalizada/config';
import { formatarMedida } from '@/lib/visao-personalizada/formato';
import {
  recortarTabela,
  rotuloDe,
  type DadosVisao,
  type Pivo,
} from '@/lib/visao-personalizada/pivo';

export function TabelaVisao({
  pivo,
  config,
  dados,
}: {
  pivo: Pivo;
  config: ConfigVisao;
  dados: DadosVisao;
}) {
  const { linhas, colunas, avisos } = recortarTabela(pivo, config);
  const fmt = (v: number) => formatarMedida(config.indicador, v);
  const canto = config.colunas
    ? `${ROTULOS_DIMENSAO_VISAO[config.linhas]} \\ ${ROTULOS_DIMENSAO_VISAO[config.colunas]}`
    : ROTULOS_DIMENSAO_VISAO[config.linhas];
  return (
    <div className="flex flex-col gap-2">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead scope="col">{canto}</TableHead>
            {colunas.map((c) => (
              <TableHead key={c} scope="col" className="text-right">
                {rotuloDe(dados, config.colunas!, c)}
              </TableHead>
            ))}
            <TableHead scope="col" className="text-right font-bold">
              Total
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((l) => (
            <TableRow key={l}>
              <TableHead scope="row" className="font-medium text-ink">
                {rotuloDe(dados, config.linhas, l)}
              </TableHead>
              {colunas.map((c) => (
                <TableCell key={c} className="text-right tabular-nums">
                  {fmt(pivo.valor(l, c))}
                </TableCell>
              ))}
              <TableCell className="text-right font-bold tabular-nums">
                {fmt(pivo.totalLinha(l))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
        <TableFooter>
          <TableRow className="font-bold">
            <TableHead scope="row" className="font-bold text-ink">
              Total
            </TableHead>
            {colunas.map((c) => (
              <TableCell key={c} className="text-right tabular-nums">
                {fmt(pivo.totalColuna(c))}
              </TableCell>
            ))}
            <TableCell className="text-right tabular-nums">{fmt(pivo.total)}</TableCell>
          </TableRow>
        </TableFooter>
      </Table>
      {avisos.map((a) => (
        <p key={a} className="text-xs text-muted-foreground">
          {a}
        </p>
      ))}
    </div>
  );
}
