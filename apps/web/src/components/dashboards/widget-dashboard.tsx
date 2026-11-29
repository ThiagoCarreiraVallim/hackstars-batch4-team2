// Um widget do dashboard (#107): o mesmo cartão do assistente (um componente por `kind`), com o
// dado de agora. No modo de edição ganha a alça de arrastar e o botão de remover.
import type { DadosWidget, VisualGrafico } from '@frota/domain';
import { Button, Card, CardContent, CardHeader, CardTitle, cn } from '@frota/ui';
import { CircleAlertIcon, GripVerticalIcon, Trash2Icon } from 'lucide-react';
import type { NomesRecorte } from '@/lib/assistente/destino';
import type { Widget } from '@/lib/dashboards/api';
import { chamadaDoWidget, estadoDoWidget } from '@/lib/dashboards/grade';
import { Artefato } from '../assistente/artefatos/artefato';

/** Classe da alça (o react-grid-layout só arrasta por ela). */
export const ALCA_WIDGET = 'alca-widget';

export interface WidgetDashboardProps {
  widget: Widget;
  dados: readonly DadosWidget[] | null;
  permitidos: readonly string[];
  nomes: NomesRecorte;
  editando?: boolean;
  removendo?: boolean;
  onRemover?: () => void;
  /** Troca o tipo de gráfico (#134): o dono grava; quem só vê troca só na tela. */
  onVisual?: (v: VisualGrafico) => void;
  /** O tipo novo está sendo gravado (trava o seletor). */
  gravandoVisual?: boolean;
}

function Aviso({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <Card className="h-full gap-2">
      <CardHeader>
        <CardTitle className="text-base font-semibold text-ink">
          <h3>{titulo}</h3>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex items-start gap-2 text-sm text-muted-foreground">
        <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <p>{texto}</p>
      </CardContent>
    </Card>
  );
}

export function WidgetDashboard({
  widget,
  dados,
  permitidos,
  nomes,
  editando = false,
  removendo = false,
  onRemover,
  onVisual,
  gravandoVisual = false,
}: WidgetDashboardProps) {
  const estado = estadoDoWidget(widget, dados);
  return (
    <section aria-label={widget.titulo} className="flex h-full min-h-0 flex-col gap-2">
      {editando && (
        <div
          className={cn(
            ALCA_WIDGET,
            'flex min-h-11 cursor-grab items-center gap-2 rounded-lg border bg-muted px-2 text-sm font-medium text-ink active:cursor-grabbing',
          )}
        >
          <GripVerticalIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{widget.titulo}</span>
          {onRemover && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-11 sm:size-9"
              aria-label={`Remover ${widget.titulo}`}
              disabled={removendo}
              onClick={onRemover}
            >
              <Trash2Icon aria-hidden="true" />
            </Button>
          )}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto rounded-xl">
        {estado.tipo === 'ok' ? (
          <Artefato
            // o tipo salvo mudou (ou voltou depois de erro): o seletor recomeça dele
            key={widget.visual ?? 'padrao'}
            artefato={estado.artefato}
            chamada={chamadaDoWidget(widget)}
            permitidos={permitidos}
            nomes={nomes}
            onVisual={onVisual}
            travado={gravandoVisual}
          />
        ) : (
          <Aviso
            titulo={widget.titulo}
            texto={estado.tipo === 'erro' ? estado.mensagem : 'Sem dados agora. Use Atualizar.'}
          />
        )}
      </div>
    </section>
  );
}
