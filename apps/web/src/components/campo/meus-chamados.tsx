// "Meus chamados" da aba Chamados do /campo: chamados abertos pelo condutor da sessão, do mais
// novo para o mais antigo, com status (C5 e atuais), prazo, atraso, evidências e histórico.
import { AvisoSimulado, Badge, Card, CardContent, CardHeader, CardTitle } from '@frota/ui';
import type { CampoApi, ChamadoCampo } from '@/lib/campo/api';
import { carregar } from '@/lib/campo/carga';
import {
  STATUS_CHAMADO_CAMPO,
  estaAtrasado,
  linhasHistorico,
  ordenarChamados,
  prazoEmDias,
} from '@/lib/campo/chamados';
import { ErroCard } from './estados';

function ItemChamado({ c, agora }: { c: ChamadoCampo; agora: Date }) {
  const status = STATUS_CHAMADO_CAMPO[c.status];
  return (
    <li className="flex min-w-0 flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={status.tom}>{status.rotulo}</Badge>
        {estaAtrasado(c, agora) && <Badge variant="critico">Atrasado</Badge>}
        {c.simulado && <AvisoSimulado />}
      </div>
      <p className="line-clamp-3 text-sm font-semibold break-words text-ink">
        {c.categoria} · {c.descricao}
      </p>
      <p className="text-xs text-muted-foreground tabular-nums">
        {`Responsável: ${c.responsavel ?? 'a definir'} · prazo ${prazoEmDias(c.slaHoras)} dia(s)`}
      </p>
      <p className="text-xs text-muted-foreground tabular-nums">{`Evidências: ${c.evidencias}`}</p>
      <details className="group text-xs">
        <summary className="flex min-h-11 cursor-pointer items-center font-medium text-primary">
          Histórico
        </summary>
        <ul className="flex flex-col gap-1 border-l border-border pl-3 text-muted-foreground tabular-nums">
          {linhasHistorico(c).map((linha, i) => (
            <li key={i}>{linha}</li>
          ))}
        </ul>
      </details>
    </li>
  );
}

export function ListaMeusChamados({
  chamados,
  agora,
}: {
  chamados: readonly ChamadoCampo[];
  agora: Date;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Meus chamados</CardTitle>
      </CardHeader>
      <CardContent>
        {chamados.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nenhum chamado ainda.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {ordenarChamados(chamados).map((c) => (
              <ItemChamado key={c.id} c={c} agora={agora} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

/** Server Component: busca os chamados do condutor da sessão (use dentro de Suspense). */
export async function MeusChamados({
  api,
  condutorId,
  agora = new Date(),
}: {
  api: Pick<CampoApi, 'chamados'>;
  condutorId: string;
  agora?: Date;
}) {
  const carga = await carregar(() => api.chamados(condutorId));
  if (!carga.ok) return <ErroCard secao="seus chamados" proibido={carga.proibido} />;
  return <ListaMeusChamados chamados={carga.dado} agora={agora} />;
}
