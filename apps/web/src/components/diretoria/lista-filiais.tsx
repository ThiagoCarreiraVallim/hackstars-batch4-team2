// "As 3 melhores / piores filiais": posição, cidade, empresa, relação com a meta e a nota.
import { Card, CardContent, CardHeader, CardTitle, cn, TOM_TEXTO } from '@frota/ui';
import Link from 'next/link';
import type { FilialRanking } from '@/lib/diretoria/api';
import { emRelacaoAMeta } from '@/lib/diretoria/apresentacao';
import { BadgeNota } from './ranking-nota';

export function ListaFiliais({
  titulo,
  itens,
  href,
  vazio = 'Sem filiais no período.',
}: {
  titulo: string;
  itens: FilialRanking[];
  href: (filialId: string) => string;
  vazio?: string;
}) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base text-ink">
          <h2>{titulo}</h2>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {itens.length === 0 ? (
          <p className="text-sm text-muted-foreground">{vazio}</p>
        ) : (
          <ol className="flex flex-col gap-1">
            {itens.map((f) => {
              const meta = emRelacaoAMeta(f.excessoMetaReais);
              return (
                <li key={f.filialId}>
                  <Link
                    href={href(f.filialId)}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 py-1 hover:bg-muted"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="font-medium text-ink">
                        <span className="text-muted-foreground tabular-nums">{f.posicao}º</span>{' '}
                        {f.cidade}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {f.empresa} ·{' '}
                        <span className={cn('tabular-nums', TOM_TEXTO[meta.tom])}>
                          {meta.texto}
                        </span>
                      </span>
                    </span>
                    <BadgeNota nota={f.nota} />
                  </Link>
                </li>
              );
            })}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
