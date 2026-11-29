// Prévia da importação: contadores, erros por linha, avisos (recolhíveis) e a amostra das
// primeiras linhas válidas. Os dados pessoais já chegam mascarados/pseudonimizados da API.
import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
} from '@frota/ui';
import { ChevronDownIcon } from 'lucide-react';
import type { ResultadoEnvio } from '@/lib/importacao-api/api';
import {
  AMOSTRA_MAX,
  amostraDaPrevia,
  contadoresDaPrevia,
  podeAplicar,
  textoAplicar,
  textoResultado,
} from '@/lib/importacao-api/apresentacao';
import { formatarNumero } from '@/lib/formatar';

const TOM_CONTADOR = {
  neutro: 'bg-muted text-foreground',
  ok: 'bg-ok-suave text-ok',
  critico: 'bg-critico-suave text-critico',
  atencao: 'bg-atencao-suave text-atencao',
  info: 'bg-info-suave text-info',
} as const;

function ListaAvisos({ avisos, aberto }: { avisos: string[]; aberto: boolean }) {
  if (avisos.length === 0) return null;
  return (
    <Collapsible defaultOpen={aberto} className="rounded-xl border border-border">
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="w-full justify-between">
          {`${formatarNumero(avisos.length)} ${avisos.length === 1 ? 'aviso' : 'avisos'}`}
          <ChevronDownIcon aria-hidden="true" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <ul aria-label="Avisos" className="flex flex-col gap-1 px-4 pb-3 text-sm text-atencao">
          {avisos.map((a, i) => (
            <li key={`${i}-${a}`}>{a}</li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function PreviaImportacao({
  resultado,
  pendente = false,
  onAplicar,
  avisosAbertos = false,
}: {
  resultado: ResultadoEnvio;
  pendente?: boolean;
  onAplicar?: () => void;
  avisosAbertos?: boolean;
}) {
  const amostra = amostraDaPrevia(resultado.previa);
  const avisos = resultado.aplicacao
    ? [...resultado.avisos, ...resultado.aplicacao.avisos]
    : resultado.avisos;
  const aplicavel = podeAplicar(resultado);

  return (
    <div className="flex flex-col gap-4">
      <dl aria-label="Contadores da prévia" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {contadoresDaPrevia(resultado).map((c) => (
          <div
            key={c.rotulo}
            className={cn('flex flex-col rounded-xl px-4 py-3', TOM_CONTADOR[c.tom])}
          >
            <dt className="text-sm font-semibold">{c.rotulo}</dt>
            <dd className="text-2xl font-bold tabular-nums">{formatarNumero(c.valor)}</dd>
          </div>
        ))}
      </dl>

      {resultado.aplicada && (
        <p role="status" className="rounded-lg bg-ok-suave p-3 text-sm font-semibold text-ok">
          Importação gravada: {textoResultado(resultado)}
        </p>
      )}

      {resultado.erros.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="font-semibold text-ink">Linhas com erro</h3>
          <Table aria-label="Linhas com erro">
            <TableHeader>
              <TableRow>
                <TableHead>Aba</TableHead>
                <TableHead className="text-right">Linha</TableHead>
                <TableHead>Mensagens</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {resultado.erros.map((e, i) => (
                <TableRow key={`${e.aba}:${e.linha}:${i}`}>
                  <TableCell>{e.aba}</TableCell>
                  <TableCell className="text-right tabular-nums">{e.linha}</TableCell>
                  <TableCell className="whitespace-normal text-critico">
                    {e.mensagens.join('; ')}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhuma linha com erro.</p>
      )}

      <ListaAvisos avisos={avisos} aberto={avisosAbertos} />

      <div className="flex flex-col gap-2">
        <h3 className="flex flex-wrap items-center gap-2 font-semibold text-ink">
          {`Primeiras ${AMOSTRA_MAX} linhas válidas`}
          {amostra.pseudonimizado && <Badge variant="info">pseudonimizado</Badge>}
        </h3>
        {amostra.linhas.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhuma linha válida para gravar.</p>
        ) : (
          <Table aria-label="Amostra das linhas válidas">
            <TableHeader>
              <TableRow>
                {amostra.colunas.map((c, i) => (
                  <TableHead
                    key={c}
                    className={amostra.numericas.includes(i) ? 'text-right' : undefined}
                  >
                    {c}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {amostra.linhas.map((l) => (
                <TableRow key={l.chave}>
                  {l.celulas.map((v, i) => (
                    <TableCell
                      key={amostra.colunas[i]}
                      className={
                        amostra.numericas.includes(i) ? 'text-right tabular-nums' : undefined
                      }
                    >
                      {v}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {!resultado.aplicada && (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={onAplicar} disabled={!aplicavel || pendente}>
            {textoAplicar(resultado.importacao.linhasValidas)}
          </Button>
          {!aplicavel && (
            <span className="text-sm text-muted-foreground">
              Corrija o arquivo: não há linha válida para gravar.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
