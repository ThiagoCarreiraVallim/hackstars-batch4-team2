'use client';

import type { ArtefatoDe } from '@frota/domain';
import {
  Button,
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  cn,
} from '@frota/ui';
import { DownloadIcon } from 'lucide-react';
import { csvDoRelatorio, formatarCelula, nomeDoCsv } from '@/lib/assistente/formato';
import { MolduraArtefato, type PropsArtefato } from './moldura';

/** Baixa o CSV no navegador (BOM para o Excel ler os acentos). */
export function baixarCsv(a: ArtefatoDe<'report'>, doc: Document = document): void {
  const blob = new Blob([`\ufeff${csvDoRelatorio(a)}`], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = doc.createElement('a');
  link.href = url;
  link.download = nomeDoCsv(a.title);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

const numerica = (a: ArtefatoDe<'report'>, chave: string) =>
  a.rows.some((r) => typeof r[chave] === 'number');

/** `report` → tabela com a linha de totais e a exportação em CSV. */
export function ArtefatoReport({
  artefato: a,
  recorte,
  destino,
  acoes,
}: PropsArtefato<ArtefatoDe<'report'>>) {
  const direita = new Set(a.columns.filter((c) => numerica(a, c.key)).map((c) => c.key));
  const nota = [
    a.note,
    a.total !== undefined && a.total > a.rows.length
      ? `Mostrando ${a.rows.length} de ${a.total} linhas.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <MolduraArtefato
      titulo={a.title}
      subtitulo={a.subtitle}
      recorte={recorte}
      destino={destino}
      nota={nota || undefined}
      acoes={
        a.rows.length > 0 || acoes ? (
          <>
            {a.rows.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 sm:h-9"
                onClick={() => baixarCsv(a)}
              >
                <DownloadIcon aria-hidden="true" />
                Baixar CSV
              </Button>
            ) : null}
            {acoes}
          </>
        ) : null
      }
    >
      <div className="relative max-h-96 overflow-auto rounded-lg border">
        <Table>
          <TableCaption className="sr-only">{a.title}</TableCaption>
          <TableHeader className="sticky top-0 bg-muted">
            <TableRow>
              {a.columns.map((c) => (
                <TableHead
                  key={c.key}
                  scope="col"
                  className={cn('px-3 font-semibold', direita.has(c.key) && 'text-right')}
                >
                  {c.label}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {a.rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={a.columns.length}
                  className="px-3 py-6 text-center text-muted-foreground"
                >
                  Nenhuma linha no período.
                </TableCell>
              </TableRow>
            ) : (
              a.rows.map((r, i) => (
                <TableRow key={i}>
                  {a.columns.map((c) => (
                    <TableCell
                      key={c.key}
                      className={cn(
                        'px-3 whitespace-normal',
                        direita.has(c.key) && 'text-right tabular-nums',
                      )}
                    >
                      {formatarCelula(r[c.key], c.unit)}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
          {a.totals && (
            <TableFooter>
              <TableRow>
                {a.columns.map((c, i) => (
                  <TableCell
                    key={c.key}
                    className={cn(
                      'px-3 font-semibold',
                      direita.has(c.key) && 'text-right tabular-nums',
                    )}
                  >
                    {a.totals![c.key] === undefined || a.totals![c.key] === null
                      ? i === 0
                        ? 'Total'
                        : ''
                      : formatarCelula(a.totals![c.key], c.unit)}
                  </TableCell>
                ))}
              </TableRow>
            </TableFooter>
          )}
        </Table>
      </div>
    </MolduraArtefato>
  );
}
