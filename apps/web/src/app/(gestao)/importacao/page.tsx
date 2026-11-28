import {
  AvisoSimulado,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  OrigemBadge,
  PageHeader,
  SelectField,
  StatusBadge,
  buttonClassName,
} from '@frota/ui';
import type { Metadata } from 'next';
import {
  listarImportacoes,
  obterPreviaImportacao,
  type Importacao,
  type PreviaLinha,
} from '@/lib/dados';
import { formatarNumero } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Integrações e importações' };
export const dynamic = 'force-dynamic';

export default async function ImportacaoPage() {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <EmptyState titulo="Sem permissão" />;
  const [importacoes, previa] = await Promise.all([listarImportacoes(), obterPreviaImportacao()]);
  const erros = previa.filter((l) => l.erro).length;

  return (
    <>
      <PageHeader
        titulo="Integrações e importações"
        subtitulo="De onde vem cada dado e quando chegou (F02)"
        acoes={<AvisoSimulado />}
      />
      <Card className="p-2">
        <DataTable<Importacao>
          legenda="Fontes de dados"
          linhas={importacoes}
          chaveLinha={(i) => i.id}
          colunas={[
            {
              chave: 'fonte',
              titulo: 'Fonte',
              render: (i) => (
                <span className="flex flex-col gap-1">
                  <span className="font-semibold">{i.fonte}</span>
                  <OrigemBadge origem={i.origem} />
                </span>
              ),
            },
            {
              chave: 'arquivo',
              titulo: 'Arquivo',
              render: (i) => <span className="font-mono text-xs">{i.arquivo}</span>,
            },
            { chave: 'recebido', titulo: 'Recebido', render: (i) => i.recebidoEm },
            {
              chave: 'linhas',
              titulo: 'Linhas',
              alinhar: 'direita',
              render: (i) => formatarNumero(i.linhas),
            },
            { chave: 'erros', titulo: 'Erros', alinhar: 'direita', render: (i) => i.erros },
            {
              chave: 'situacao',
              titulo: 'Situação',
              render: (i) => <StatusBadge tom={i.situacao.tom}>{i.situacao.texto}</StatusBadge>,
            },
          ]}
        />
      </Card>
      <Card>
        <CardHeader
          titulo="Importar arquivo de rastreador"
          descricao="Envie o CSV do Mobi7 ou do SigaSul. Antes de gravar, cada linha é validada e você vê a prévia com os erros (R7)."
        />
        <form className="grid gap-4 md:grid-cols-[240px_1fr_auto] md:items-end">
          <SelectField
            id="layout"
            name="layout"
            rotulo="Layout"
            opcoes={[
              { valor: 'mobi7', rotulo: 'Mobi7 (CSV)' },
              { valor: 'sigasul', rotulo: 'SigaSul (CSV)' },
            ]}
          />
          <div className="flex flex-col gap-1.5">
            <label htmlFor="arquivo" className="text-sm font-semibold text-ink">
              Arquivo
            </label>
            <input
              id="arquivo"
              name="arquivo"
              type="file"
              accept=".csv,text/csv"
              className="min-h-11 rounded-lg border border-border bg-white px-3 py-2 text-sm"
            />
          </div>
          <button type="button" className={buttonClassName('primary')}>
            Ver prévia
          </button>
        </form>
        <h3 className="mt-6 mb-2 font-bold text-ink">
          Prévia · mobi7-2026-11-28.csv · {previa.length - erros} linhas ok, {erros} com erro
        </h3>
        <DataTable<PreviaLinha>
          legenda="Prévia da importação"
          linhas={previa}
          chaveLinha={(l) => String(l.linha)}
          colunas={[
            { chave: 'linha', titulo: 'Linha', render: (l) => l.linha },
            { chave: 'placa', titulo: 'Placa', render: (l) => l.placa },
            { chave: 'data', titulo: 'Data', render: (l) => l.data },
            { chave: 'km', titulo: 'Km', alinhar: 'direita', render: (l) => l.km },
            {
              chave: 'erro',
              titulo: 'Validação',
              render: (l) =>
                l.erro ? (
                  <StatusBadge tom="critico">{l.erro}</StatusBadge>
                ) : (
                  <StatusBadge tom="sucesso">OK</StatusBadge>
                ),
            },
          ]}
        />
        <div className="mt-4 flex flex-wrap gap-2">
          <button type="button" className={buttonClassName('primary')}>
            Gravar {previa.length - erros} linhas válidas
          </button>
          <button type="button" className={buttonClassName('ghost')}>
            Baixar erros
          </button>
        </div>
      </Card>
    </>
  );
}
