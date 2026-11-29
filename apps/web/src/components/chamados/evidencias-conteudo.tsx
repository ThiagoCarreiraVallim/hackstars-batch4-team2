// Corpo do modal de evidências (modalEv): tabela com o SHA-256 de cada arquivo e o histórico
// do chamado. Separado do Dialog para renderizar no teste sem portal.
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Timeline,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  type TimelineItem,
} from '@frota/ui';
import type { EvidenciaTipo } from '@frota/domain';
import type { Chamado } from '@/lib/chamados-api/api';
import { codigoCurto } from '@/lib/chamados-api/kanban';
import { formatarDataHora } from '@/lib/formatar';

const ROTULO_TIPO: Record<EvidenciaTipo, string> = {
  foto: 'Foto',
  video: 'Vídeo',
  documento: 'Documento',
};

export function hrefEvidencia(chamadoId: string, evidenciaId: string): string {
  return `/api/chamados/${encodeURIComponent(chamadoId)}/evidencias/${encodeURIComponent(evidenciaId)}`;
}

function itensDoHistorico(historico: Chamado['historico']): TimelineItem[] {
  return historico.map((e, i) => ({
    id: `${e.em}-${i}`,
    quando: formatarDataHora(new Date(e.em)),
    titulo: e.texto,
    detalhe: e.atorNome ? `por ${e.atorNome}` : undefined,
    tom:
      e.paraEtapa === 'resolvido' ? 'sucesso' : e.paraEtapa === 'em_tratamento' ? 'info' : 'neutro',
  }));
}

export function EvidenciasConteudo({
  chamado,
}: {
  chamado: Pick<Chamado, 'id' | 'evidencias' | 'historico'>;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {chamado.evidencias.length === 0 ? (
        <p className="text-sm text-muted-foreground">Este chamado não tem evidências anexadas.</p>
      ) : (
        <TooltipProvider>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Arquivo</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Data e hora</TableHead>
                <TableHead>Código</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {chamado.evidencias.map((ev) => (
                <TableRow key={ev.id}>
                  <TableCell className="max-w-48 truncate">
                    <a
                      href={hrefEvidencia(chamado.id, ev.id)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline"
                    >
                      {ev.nome}
                    </a>
                  </TableCell>
                  <TableCell>{ROTULO_TIPO[ev.tipo]}</TableCell>
                  <TableCell className="tabular-nums">
                    {formatarDataHora(new Date(ev.criadoEm))}
                  </TableCell>
                  <TableCell>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          className="min-h-11 font-mono text-xs"
                          aria-label={`SHA-256 ${ev.sha256}`}
                        >
                          {codigoCurto(ev.sha256)}
                        </button>
                      </TooltipTrigger>
                      <TooltipContent className="font-mono break-all">{ev.sha256}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="text-xs text-muted-foreground">
            Integridade: o código muda se o arquivo for alterado. Serve de prova para contestar
            cobranças.
          </p>
        </TooltipProvider>
      )}
      <section aria-labelledby={`historico-${chamado.id}`} className="flex flex-col gap-2">
        <h3 id={`historico-${chamado.id}`} className="font-semibold text-ink">
          Histórico
        </h3>
        <Timeline
          rotulo="Histórico do chamado"
          itens={itensDoHistorico(chamado.historico)}
          vazio="Sem eventos registrados."
        />
      </section>
    </div>
  );
}
