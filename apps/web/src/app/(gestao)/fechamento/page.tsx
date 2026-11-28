import {
  AvisoSimulado,
  Card,
  CardHeader,
  DataTable,
  EmptyState,
  OrigemBadge,
  PageHeader,
  StatTile,
  StatusBadge,
  buttonClassName,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { obterFechamento, type DocumentoFechamento } from '@/lib/dados';
import { formatarMoeda } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Fechamento mensal' };
export const dynamic = 'force-dynamic';

export default async function FechamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ verificar?: string }>;
}) {
  const { permitido } = await exigirEscopo('fechamento:gerar');
  if (!permitido)
    return <EmptyState titulo="Sem permissão" descricao="Seu perfil não gera o fechamento." />;
  const { verificar } = await searchParams;
  const f = await obterFechamento();
  const total = f.documentos.reduce((s, d) => s + d.valor, 0);

  return (
    <>
      <PageHeader
        titulo={`Fechamento · ${f.mes}`}
        subtitulo="NF-e lida do XML sem IA; PDF passa pela IA e sempre é revisado (F05)"
        acoes={
          <>
            <AvisoSimulado />
            <button type="button" className={buttonClassName('primary')}>
              Enviar pacote ao financeiro
            </button>
          </>
        }
      />
      <section aria-label="Resumo" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile
          rotulo="NF-e lidas do XML"
          valor={String(f.contadores.xml)}
          variacao="sem digitação, sem IA"
          tom="sucesso"
        />
        <StatTile
          rotulo="PDFs lidos por IA"
          valor={String(f.contadores.pdf)}
          variacao="todos revisados por pessoa"
          tom="ia"
        />
        <StatTile
          rotulo="Divergências"
          valor={String(f.contadores.divergencias)}
          variacao="contra o Prime e o contrato"
          tom="atencao"
        />
        <StatTile
          rotulo="Tempo do fechamento"
          valor={f.tempo.agora}
          variacao={`antes: ${f.tempo.antes}`}
          tom="sucesso"
        />
      </section>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="p-2">
          <DataTable<DocumentoFechamento>
            legenda="Documentos do mês"
            linhas={f.documentos}
            chaveLinha={(d) => d.id}
            colunas={[
              { chave: 'filial', titulo: 'Filial', render: (d) => d.filial },
              {
                chave: 'forn',
                titulo: 'Fornecedor',
                render: (d) => (
                  <span className="flex flex-col">
                    <span className="font-semibold">{d.fornecedor}</span>
                    <span className="text-xs text-muted">{d.cnpj}</span>
                  </span>
                ),
              },
              {
                chave: 'metodo',
                titulo: 'Leitura',
                render: (d) => (
                  <OrigemBadge
                    origem={d.metodo === 'xml' ? 'xml' : 'ia'}
                    atualizado={d.metodo === 'ia' ? 'revisar' : undefined}
                  />
                ),
              },
              { chave: 'cc', titulo: 'Centro de custo', render: (d) => d.centroCusto },
              {
                chave: 'conf',
                titulo: 'Conferência',
                render: (d) => (
                  <StatusBadge tom={d.conferencia.tom}>{d.conferencia.texto}</StatusBadge>
                ),
              },
              {
                chave: 'valor',
                titulo: 'Valor',
                alinhar: 'direita',
                render: (d) => formatarMoeda(d.valor),
              },
            ]}
          />
          <p className="px-3 py-2 text-right text-sm text-muted">
            Total dos documentos listados:{' '}
            <strong className="text-ink">{formatarMoeda(total)}</strong>
          </p>
        </Card>
        <Card>
          <CardHeader
            titulo="Pacote assinado"
            descricao="O QR abre a página de verificação com o hash de cada arquivo."
          />
          <div
            aria-hidden="true"
            className="mx-auto mb-4 grid size-32 grid-cols-6 gap-0.5 rounded-lg border border-border p-2"
          >
            {Array.from({ length: 36 }, (_, i) => (
              <span key={i} className={(i * 7) % 3 ? 'bg-ink' : 'bg-white'} />
            ))}
          </div>
          <p className="mb-2 text-center font-mono text-xs text-muted">{f.pacote.hash}</p>
          <ul className="flex flex-col gap-1 text-sm">
            {f.pacote.arquivos.map((a) => (
              <li key={a.nome} className="flex justify-between gap-2">
                <span>{a.nome}</span>
                <span className="font-mono text-xs text-muted">{a.hash}</span>
              </li>
            ))}
          </ul>
          {verificar === 'ok' && (
            <p role="status" className="mt-3">
              <StatusBadge tom="sucesso">Original: hashes conferem</StatusBadge>
            </p>
          )}
          {verificar === 'alterado' && (
            <p role="status" className="mt-3">
              <StatusBadge tom="critico">Arquivo alterado: hash não confere</StatusBadge>
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link
              href="/fechamento?verificar=ok"
              scroll={false}
              className={buttonClassName('ghost')}
            >
              Conferir original
            </Link>
            <Link
              href="/fechamento?verificar=alterado"
              scroll={false}
              className={buttonClassName('ghost')}
            >
              Testar alterado
            </Link>
          </div>
        </Card>
      </div>
    </>
  );
}
