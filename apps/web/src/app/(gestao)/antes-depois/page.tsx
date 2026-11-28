import { AvisoSimulado, Card, DataTable, EmptyState, PageHeader, StatusBadge } from '@frota/ui';
import type { Metadata } from 'next';
import { obterAntesDepois, type LinhaAntesDepois } from '@/lib/dados';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Antes × Depois' };
export const dynamic = 'force-dynamic';

export default async function AntesDepoisPage() {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <EmptyState titulo="Sem permissão" />;
  const linhas = await obterAntesDepois();
  return (
    <>
      <PageHeader
        titulo="Antes × Depois"
        subtitulo="O que muda na rotina da frota com o Frota 360"
        acoes={<AvisoSimulado />}
      />
      <Card className="p-2">
        <DataTable<LinhaAntesDepois>
          legenda="Comparação antes e depois"
          linhas={linhas}
          chaveLinha={(l) => l.tema}
          colunas={[
            {
              chave: 'tema',
              titulo: 'Tema',
              render: (l) => <span className="font-semibold">{l.tema}</span>,
            },
            {
              chave: 'antes',
              titulo: 'Antes',
              render: (l) => <span className="text-muted">{l.antes}</span>,
            },
            { chave: 'depois', titulo: 'Depois', render: (l) => l.depois },
            {
              chave: 'ganho',
              titulo: 'Ganho',
              render: (l) => <StatusBadge tom="sucesso">{l.ganho}</StatusBadge>,
            },
          ]}
        />
      </Card>
    </>
  );
}
