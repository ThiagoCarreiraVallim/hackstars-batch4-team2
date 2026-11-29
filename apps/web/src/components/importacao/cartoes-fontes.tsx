// Cartões das fontes de dados da tela /importacao, cada um com a última importação
// (data, quem enviou e situação). O Prime é só leitura: quem carrega é o CLI importar:prime.
import { Badge, Card, CardContent, CardDescription, CardHeader, CardTitle } from '@frota/ui';
import type { Importacao } from '@/lib/importacao-api/api';
import {
  CARTOES_FONTE,
  NENHUMA_IMPORTACAO,
  SITUACAO_BADGE,
  resumoImportacao,
  type FonteCartao,
} from '@/lib/importacao-api/apresentacao';

export function CartoesFontes({ ultimas }: { ultimas: Record<FonteCartao, Importacao | null> }) {
  return (
    <section aria-label="Fontes de dados" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {CARTOES_FONTE.map((c) => {
        const ultima = ultimas[c.fonte];
        const badge = ultima ? SITUACAO_BADGE[ultima.situacao] : null;
        return (
          <Card key={c.fonte} data-fonte={c.fonte}>
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                {c.titulo}
                {c.somenteLeitura && <Badge variant="neutro">Só leitura</Badge>}
              </CardTitle>
              <CardDescription>{c.descricao}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm">
              {ultima && badge ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={badge.variant}>{badge.rotulo}</Badge>
                  <span className="text-muted-foreground tabular-nums">
                    {resumoImportacao(ultima)}
                  </span>
                </div>
              ) : (
                <span className="text-muted-foreground">{NENHUMA_IMPORTACAO}</span>
              )}
              {c.somenteLeitura && (
                <span className="text-muted-foreground">
                  Carregado pelo <code>importar:prime</code>.
                </span>
              )}
              {c.aviso && (
                <p role="note" className="rounded-lg bg-atencao-suave p-3 text-atencao">
                  {c.aviso}
                </p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}
