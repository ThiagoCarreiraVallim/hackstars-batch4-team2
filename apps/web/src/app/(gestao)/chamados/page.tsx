import { CHAMADO_STATUS } from '@frota/domain';
import {
  AvisoSimulado,
  Card,
  DataTable,
  EmptyState,
  PageHeader,
  StatusBadge,
  Tabs,
  type LinkComponent,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PRIORIDADE_CHAMADO, STATUS_CHAMADO, listarChamados, type ChamadoLinha } from '@/lib/dados';
import { formatarDataHora, formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Chamados' };
export const dynamic = 'force-dynamic';

const CANAIS = { whatsapp: 'WhatsApp', formulario: 'App do condutor', web: 'Web' } as const;

export default async function ChamadosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { permitido } = await exigirEscopo('chamados:gerir');
  if (!permitido)
    return <EmptyState titulo="Sem permissão" descricao="Seu perfil não atende chamados." />;
  const { status } = await searchParams;
  const chamados = await listarChamados({ status });

  return (
    <>
      <PageHeader
        titulo="Chamados"
        subtitulo="Fila por SLA · WhatsApp, app do condutor e web (F08)"
        acoes={<AvisoSimulado />}
      />
      <Tabs
        rotulo="Filtrar por status"
        ativo={status ?? 'todos'}
        Link={Link as LinkComponent}
        itens={[
          { id: 'todos', rotulo: 'Todos', href: '/chamados' },
          ...CHAMADO_STATUS.map((s) => ({
            id: s,
            rotulo: STATUS_CHAMADO[s].rotulo,
            href: `/chamados?status=${s}`,
          })),
        ]}
      />
      <Card className="p-2">
        <DataTable<ChamadoLinha>
          legenda="Fila de chamados"
          linhas={chamados}
          chaveLinha={(c) => c.id}
          vazio="Nenhum chamado com este status."
          colunas={[
            {
              chave: 'n',
              titulo: '#',
              render: (c) => <span className="font-bold">#{c.numero}</span>,
            },
            {
              chave: 'cat',
              titulo: 'Assunto',
              render: (c) => (
                <span className="flex flex-col">
                  <span className="font-semibold">{c.categoria}</span>
                  <span className="text-xs text-muted">{c.descricao}</span>
                </span>
              ),
            },
            {
              chave: 'placa',
              titulo: 'Veículo',
              render: (c) =>
                c.placa ? (
                  <Link
                    href={`/veiculos/${c.placa}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {formatarPlaca(c.placa)}
                  </Link>
                ) : (
                  '—'
                ),
            },
            { chave: 'filial', titulo: 'Filial', render: (c) => c.filial ?? '—' },
            { chave: 'canal', titulo: 'Canal', render: (c) => CANAIS[c.canal] },
            {
              chave: 'prio',
              titulo: 'Prioridade',
              render: (c) => (
                <StatusBadge tom={PRIORIDADE_CHAMADO[c.prioridade].tom}>
                  {PRIORIDADE_CHAMADO[c.prioridade].rotulo}
                </StatusBadge>
              ),
            },
            {
              chave: 'status',
              titulo: 'Status',
              render: (c) => (
                <StatusBadge tom={STATUS_CHAMADO[c.status].tom}>
                  {STATUS_CHAMADO[c.status].rotulo}
                </StatusBadge>
              ),
            },
            {
              chave: 'sla',
              titulo: 'SLA',
              render: (c) =>
                c.status === 'resolvido' || c.status === 'cancelado' ? (
                  <span className="text-muted">encerrado</span>
                ) : c.slaRestante < 0 ? (
                  <StatusBadge tom="critico">estourado há {-c.slaRestante} h</StatusBadge>
                ) : (
                  <span className={c.slaRestante <= 8 ? 'font-bold text-critico' : ''}>
                    faltam {c.slaRestante} h
                  </span>
                ),
            },
            { chave: 'aberto', titulo: 'Aberto em', render: (c) => formatarDataHora(c.abertoEm) },
            {
              chave: 'resp',
              titulo: 'Responsável',
              render: (c) => c.responsavel ?? <span className="text-muted">sem responsável</span>,
            },
          ]}
        />
      </Card>
    </>
  );
}
