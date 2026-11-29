// Estados comuns dos cards do /campo: carregando (Skeleton), erro de API, sem permissão e
// alerta (não há Alert no @frota/ui; este segue os tokens ok/atencao/critico/info).
import { Card, CardContent, Skeleton, cn } from '@frota/ui';
import type { ReactNode } from 'react';

export function CardCarregando({ linhas = 3 }: { linhas?: number }) {
  return (
    <Card aria-busy="true" aria-label="Carregando">
      <CardContent className="flex flex-col gap-3">
        <Skeleton className="h-5 w-1/2" />
        {Array.from({ length: linhas }, (_, i) => (
          <Skeleton key={i} className="h-4 w-full" />
        ))}
      </CardContent>
    </Card>
  );
}

const TONS = {
  ok: 'border-ok/30 bg-ok-suave text-ok',
  atencao: 'border-atencao/30 bg-atencao-suave text-atencao',
  critico: 'border-critico/30 bg-critico-suave text-critico',
  info: 'border-info/30 bg-info-suave text-info',
} as const;

export function Alerta({
  tom,
  children,
  className,
}: {
  tom: keyof typeof TONS;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      role={tom === 'critico' ? 'alert' : 'status'}
      className={cn('rounded-lg border px-4 py-3 text-sm font-medium', TONS[tom], className)}
    >
      {children}
    </div>
  );
}

/** Erro de API de um card: "Não foi possível carregar {seção}. Tente de novo." */
export function ErroCard({ secao, proibido = false }: { secao: string; proibido?: boolean }) {
  return (
    <Alerta tom="critico">
      {proibido
        ? 'Seu perfil não pode ver isto.'
        : `Não foi possível carregar ${secao}. Tente de novo.`}
    </Alerta>
  );
}
