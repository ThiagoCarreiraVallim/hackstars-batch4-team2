'use client';

// No celular, as três colunas do kanban viram abas (Tabs); do md para cima ficam lado a lado.
// O conteúdo de cada coluna vem pronto do servidor.
import { Badge, Tabs, TabsList, TabsTrigger, cn } from '@frota/ui';
import type { EtapaKanban } from '@frota/domain';
import { useState, type ReactNode } from 'react';

export interface ColunaAba {
  etapa: EtapaKanban;
  titulo: string;
  total: number;
  conteudo: ReactNode;
}

export function KanbanAbas({ colunas }: { colunas: ColunaAba[] }) {
  const [ativa, setAtiva] = useState<string>(colunas[0]?.etapa ?? 'novo');
  return (
    <Tabs value={ativa} onValueChange={setAtiva} className="gap-4">
      <TabsList className="h-auto w-full md:hidden">
        {colunas.map((c) => (
          <TabsTrigger key={c.etapa} value={c.etapa} className="min-h-11">
            {c.titulo}
            <Badge variant="neutro" className="tabular-nums">
              {c.total}
            </Badge>
          </TabsTrigger>
        ))}
      </TabsList>
      <div className="grid items-start gap-4 md:grid-cols-3">
        {colunas.map((c) => (
          <div
            key={c.etapa}
            data-etapa={c.etapa}
            className={cn('min-w-0', c.etapa !== ativa && 'hidden md:block')}
          >
            {c.conteudo}
          </div>
        ))}
      </div>
    </Tabs>
  );
}
