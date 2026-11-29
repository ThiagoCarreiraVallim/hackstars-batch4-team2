// Kanban de chamados (gKan): Novos, Em tratamento e Resolvidos, um Card por coluna com o
// contador. Recebe os dados já ordenados (`carregarKanban`).
import { Badge, Card, CardContent, CardHeader, CardTitle, buttonVariants } from '@frota/ui';
import Link from 'next/link';
import type { DadosKanban } from '@/lib/chamados-api/kanban';
import { COLUNAS_KANBAN } from '@/lib/chamados-api/kanban';
import { CartaoChamado } from './cartao-chamado';
import { KanbanAbas } from './kanban-abas';

export interface KanbanChamadosProps {
  dados: DadosKanban;
  agora: Date;
  podeReabrir: boolean;
  /** Link "ver mais" dos resolvidos; só quando há mais que o limite. */
  hrefMaisResolvidos?: string;
}

export function KanbanChamados({
  dados,
  agora,
  podeReabrir,
  hrefMaisResolvidos,
}: KanbanChamadosProps) {
  return (
    <KanbanAbas
      colunas={COLUNAS_KANBAN.map((col) => {
        const chamados = dados.colunas[col.etapa];
        const id = `coluna-${col.etapa}`;
        return {
          etapa: col.etapa,
          titulo: col.titulo,
          total: chamados.length,
          conteudo: (
            <section aria-labelledby={id}>
              <Card className="gap-3 bg-muted/40 py-4">
                <CardHeader className="flex items-center justify-between px-4">
                  <CardTitle className="text-base text-ink">
                    <h2 id={id}>{col.titulo}</h2>
                  </CardTitle>
                  <Badge variant="neutro" className="tabular-nums">
                    {chamados.length}
                  </Badge>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 px-3">
                  {chamados.length === 0 ? (
                    <p className="px-1 text-sm text-muted-foreground">{col.vazio}</p>
                  ) : (
                    chamados.map((c) => (
                      <CartaoChamado
                        key={c.id}
                        chamado={c}
                        agora={agora}
                        podeReabrir={podeReabrir}
                      />
                    ))
                  )}
                  {col.etapa === 'resolvido' && dados.maisResolvidos && hrefMaisResolvidos && (
                    <Link
                      href={hrefMaisResolvidos}
                      scroll={false}
                      className={buttonVariants({ variant: 'outline' })}
                    >
                      Ver mais
                    </Link>
                  )}
                </CardContent>
              </Card>
            </section>
          ),
        };
      })}
    />
  );
}
