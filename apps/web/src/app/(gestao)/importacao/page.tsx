import {
  AvisoSimulado,
  Secao,
  EstadoVazio,
  PaginaCabecalho,
  StatusBadge,
  cx,
  buttonVariants,
  cn,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { lerFonte, listarFontesImportacao, obterPreviaImportacao } from '@/lib/dados';
import { formatarNumero } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Integrações e importação' };
export const dynamic = 'force-dynamic';

const href = (fonte: string, layout?: string) =>
  `/importacao?fonte=${fonte}${layout ? `&layout=${layout}` : ''}`;

export default async function ImportacaoPage({
  searchParams,
}: {
  searchParams: Promise<{ fonte?: string; layout?: string }>;
}) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido) return <EstadoVazio titulo="Sem permissão" />;
  const busca = await searchParams;
  const fonte = lerFonte(busca.fonte);
  const [fontes, p] = await Promise.all([
    listarFontesImportacao(),
    obterPreviaImportacao(fonte, busca.layout),
  ]);
  const c = p.contadores;
  const contadores = [
    { rotulo: 'Válidas', valor: c.validas, classe: 'bg-sucesso-suave text-sucesso' },
    { rotulo: 'Com erro', valor: c.comErro, classe: 'bg-critico-suave text-critico' },
    {
      rotulo: 'Duplicadas ignoradas',
      valor: c.duplicadas,
      classe: 'bg-background text-muted-foreground',
    },
  ];

  return (
    <>
      <PaginaCabecalho
        titulo="Integrações e importação"
        subtitulo="Onde há API, conectamos. Onde não há, importamos o arquivo com mapeamento salvo por fornecedor. Trocar de rastreador é trocar de adaptador."
        acoes={<AvisoSimulado />}
      />

      <nav
        aria-label="Fontes de dados"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6"
      >
        {fontes.map((f) => {
          const on = f.id === fonte;
          return (
            <Link
              key={f.id}
              href={href(f.id)}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'flex min-h-11 flex-col gap-2 rounded-2xl bg-white px-5 py-4 hover:border-primary',
                on ? 'border-2 border-primary' : 'border border-border',
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <strong className="text-[17px] text-ink">{f.nome}</strong>
                <StatusBadge tom={f.tom}>{f.selo}</StatusBadge>
              </span>
              <span className="text-[13px] text-muted-foreground">{f.descricao}</span>
              <span className="text-sm font-semibold text-foreground">{f.ultima}</span>
            </Link>
          );
        })}
      </nav>

      <Secao className="flex flex-col gap-5 px-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h2 className="text-[22px] font-extrabold text-ink">{p.titulo}</h2>
            <span className="text-sm text-muted-foreground">
              Arquivo: <strong className="text-foreground">{p.arquivo}</strong> ·{' '}
              {formatarNumero(p.totalLinhas)} linhas · enviado por {p.enviadoPor} ({p.enviadoEm})
            </span>
          </div>
          {p.layouts.length > 0 && (
            <nav aria-label="Mapeamento salvo" className="flex gap-1 rounded-xl bg-background p-1">
              {p.layouts.map((l) => (
                <Link
                  key={l.id}
                  href={href(fonte, l.id)}
                  aria-current={l.id === p.layout ? 'page' : undefined}
                  className={cx(
                    'inline-flex min-h-11 items-center rounded-lg px-4 text-sm',
                    l.id === p.layout
                      ? 'bg-ink font-bold text-white'
                      : 'font-semibold text-foreground',
                  )}
                >
                  {l.rotulo}
                </Link>
              ))}
            </nav>
          )}
        </div>

        <ol aria-label="Etapas" className="grid gap-3 md:grid-cols-3">
          {p.etapas.map((e, i) => (
            <li
              key={e.rotulo}
              aria-current={!e.feita && (i === 0 || p.etapas[i - 1]?.feita) ? 'step' : undefined}
              className={cx(
                'flex items-center gap-2.5 text-sm font-bold',
                e.feita ? 'text-sucesso' : 'text-ink',
              )}
            >
              <span
                aria-hidden="true"
                className={cx(
                  'flex size-7 items-center justify-center rounded-full',
                  e.feita ? 'bg-sucesso-suave' : 'bg-ciano-claro',
                )}
              >
                {e.feita ? '✓' : i + 1}
              </span>
              {e.rotulo}
            </li>
          ))}
        </ol>

        <div className="grid gap-6 xl:grid-cols-[5fr_6fr]">
          <div className="flex flex-col gap-2.5">
            <h3 className="font-bold text-ink">
              Mapeamento de colunas
              {p.layout ? ` · ${p.layouts.find((l) => l.id === p.layout)?.rotulo}` : ''}
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="border-b border-border px-2 py-2.5 font-semibold">
                      Coluna no arquivo
                    </th>
                    <th className="border-b border-border px-2 py-2.5 font-semibold">
                      Campo no Frota 360
                    </th>
                    <th className="border-b border-border px-2 py-2.5 font-semibold">Regra</th>
                  </tr>
                </thead>
                <tbody>
                  {p.mapeamento.map((m) => (
                    <tr key={m.coluna} className="border-b border-border/60">
                      <td className="px-2 py-2.5">
                        <code className="rounded-md bg-primary/5 px-1.5 py-0.5 text-[13px]">
                          {m.coluna}
                        </code>
                      </td>
                      <td className="px-2 py-2.5 font-semibold">{m.campo}</td>
                      <td className="px-2 py-2.5 text-muted-foreground">{m.regra}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <h3 className="font-bold text-ink">Validação antes de gravar</h3>
            <div className="grid grid-cols-3 gap-3">
              {contadores.map((k) => (
                <div
                  key={k.rotulo}
                  className={cx('flex flex-col rounded-xl px-4 py-3.5', k.classe)}
                >
                  <span className="text-[13px] font-bold">{k.rotulo}</span>
                  <strong className="text-[28px] tabular-nums">{formatarNumero(k.valor)}</strong>
                </div>
              ))}
            </div>
            {p.erros.length > 0 ? (
              <ul
                aria-label="Linhas com erro"
                className="overflow-hidden rounded-xl border border-border"
              >
                {p.erros.map((e) => (
                  <li
                    key={e.linha}
                    className="grid grid-cols-[80px_120px_minmax(0,1fr)] gap-3 border-b border-border/60 px-3.5 py-3 text-sm last:border-b-0"
                  >
                    <span className="text-muted-foreground">linha {e.linha}</span>
                    <code className="truncate text-[13px]">{e.chave}</code>
                    <span className="font-semibold text-critico">{e.mensagem}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-border px-3.5 py-3 text-sm text-muted-foreground">
                Nenhuma linha com erro.
              </p>
            )}
            {p.observacao && <p className="text-sm text-foreground">{p.observacao}</p>}
            <div className="flex flex-wrap gap-2.5">
              <button type="button" className={buttonVariants()}>
                {fonte === 'prime'
                  ? 'Sincronizar agora'
                  : `Importar ${formatarNumero(c.validas)} linhas válidas`}
              </button>
              <button
                type="button"
                disabled={p.erros.length === 0}
                className={cn(buttonVariants({ variant: 'outline' }), 'disabled:opacity-50')}
              >
                Baixar linhas com erro
              </button>
            </div>
            <span className="text-[13px] text-muted-foreground">
              A importação fica registrada na trilha de auditoria (quem, quando, arquivo, hash,
              linhas aceitas e recusadas).
            </span>
          </div>
        </div>
      </Secao>
    </>
  );
}
