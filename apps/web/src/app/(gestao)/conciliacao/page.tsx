import {
  AvisoSimulado,
  Card,
  DataTable,
  EmptyState,
  OrigemBadge,
  PageHeader,
  StatTile,
  StatusBadge,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { obterConciliacao, type LinhaConciliacao } from '@/lib/dados';
import { formatarKm, formatarMoeda, formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Conciliação de km' };
export const dynamic = 'force-dynamic';

const STATUS = {
  ok: { rotulo: 'Dentro da tolerância', tom: 'sucesso' },
  divergente: { rotulo: 'Divergente', tom: 'critico' },
  dados_insuficientes: { rotulo: 'Dados insuficientes', tom: 'neutro' },
} as const;

export default async function ConciliacaoPage() {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <EmptyState titulo="Sem permissão" />;
  const c = await obterConciliacao();
  const divergentes = c.linhas.filter((l) => l.resultado.status === 'divergente').length;

  return (
    <>
      <PageHeader
        titulo="Conciliação de km"
        subtitulo={`${c.periodo} · abastecido (Prime) × rastreado (Mobi7/SigaSul) × faturado (OS) · F06`}
        acoes={<AvisoSimulado />}
      />
      <section aria-label="Resumo" className="grid gap-4 sm:grid-cols-3">
        <StatTile
          rotulo="Km sem OS"
          valor={formatarKm(c.totalSemOs)}
          variacao={`≈ ${formatarMoeda(c.totalSemOs * c.valorKm)} a cobrar`}
          tom="atencao"
        />
        <StatTile
          rotulo="Veículos divergentes"
          valor={String(divergentes)}
          variacao="acima de 10 % de tolerância"
          tom="critico"
        />
        <StatTile
          rotulo="Valor por km"
          valor={formatarMoeda(c.valorKm)}
          variacao="tabela de deslocamento (simulada)"
        />
      </section>
      <Card className="p-2">
        <DataTable<LinhaConciliacao>
          legenda="Conciliação por veículo"
          linhas={c.linhas}
          chaveLinha={(l) => l.placa}
          colunas={[
            {
              chave: 'placa',
              titulo: 'Placa',
              render: (l) => (
                <Link
                  href={`/veiculos/${l.placa}`}
                  className="inline-flex min-h-11 items-center font-bold text-primary hover:underline"
                >
                  {formatarPlaca(l.placa)}
                </Link>
              ),
            },
            { chave: 'filial', titulo: 'Filial', render: (l) => l.filial },
            {
              chave: 'prime',
              titulo: 'Abastecido (Prime)',
              alinhar: 'direita',
              render: (l) => formatarKm(l.kmPrime),
            },
            {
              chave: 'rast',
              titulo: 'Rastreado',
              alinhar: 'direita',
              render: (l) => formatarKm(l.kmRastreador),
            },
            { chave: 'os', titulo: 'Em OS', alinhar: 'direita', render: (l) => formatarKm(l.kmOs) },
            {
              chave: 'sem',
              titulo: 'Sem OS',
              alinhar: 'direita',
              render: (l) => formatarKm(Math.max(0, l.kmRastreador - l.kmOs)),
            },
            {
              chave: 'status',
              titulo: 'Resultado',
              render: (l) => (
                <StatusBadge tom={STATUS[l.resultado.status].tom}>
                  {STATUS[l.resultado.status].rotulo}
                </StatusBadge>
              ),
            },
          ]}
        />
      </Card>
      <p className="flex flex-wrap items-center gap-2 text-sm text-muted">
        Fontes: <OrigemBadge origem="prime" atualizado="há 12 min" />{' '}
        <OrigemBadge origem="mobi7" atualizado="hoje 06:00" />{' '}
        <OrigemBadge origem="sigasul" atualizado="atrasado 1 dia" />
      </p>
    </>
  );
}
