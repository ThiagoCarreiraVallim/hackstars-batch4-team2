// "Previsão de manutenção" e "Últimos checklists" no Início do /campo.
import { Badge, Card, CardContent, CardHeader, CardTitle } from '@frota/ui';
import type { ChecklistCampo } from '@/lib/campo/api';
import { badgeRevisao, type Manutencao } from '@/lib/campo/manutencao';
import { formatarDataCurta, formatarKm } from '@/lib/formatar';

export function CardManutencao({ manutencao }: { manutencao: Manutencao }) {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>Previsão de manutenção</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1 px-4 text-sm">
        {manutencao.descricao && <p className="font-semibold text-ink">{manutencao.descricao}</p>}
        <p className="tabular-nums">{manutencao.texto}</p>
      </CardContent>
    </Card>
  );
}

export function CardUltimosChecklists({ checklists }: { checklists: ChecklistCampo[] }) {
  return (
    <Card className="gap-3 py-4">
      <CardHeader className="px-4">
        <CardTitle>Últimos checklists</CardTitle>
      </CardHeader>
      <CardContent className="px-4 text-sm">
        {checklists.length === 0 ? (
          <p className="text-muted-foreground">Nenhum checklist ainda.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {checklists.map((c) => {
              const b = badgeRevisao(c.revisao);
              return (
                <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="tabular-nums">
                    {formatarDataCurta(c.realizadoEm)}
                    {c.km !== null && ` · ${formatarKm(c.km)}`}
                  </span>
                  <Badge variant={b.tom}>{b.rotulo}</Badge>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
