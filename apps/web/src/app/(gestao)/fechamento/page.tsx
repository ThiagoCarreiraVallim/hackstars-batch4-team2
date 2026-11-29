import { AvisoSimulado, Secao, EstadoVazio, StatusBadge, cx, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { QrIlustrativo, sementeDe } from '@/components/qr-ilustrativo';
import {
  METODO_DOCUMENTO,
  SITUACAO_FECHAMENTO,
  hashCurto,
  obterFechamento,
  obterFechamentoFilial,
  verificarArquivoDemo,
} from '@/lib/dados';
import { formatarMoeda, formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Fechamento mensal' };
export const dynamic = 'force-dynamic';

export default async function FechamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ filial?: string; verificar?: string }>;
}) {
  const { permitido } = await exigirEscopo('fechamento:gerar');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não gera o fechamento." />;
  const busca = await searchParams;
  const f = await obterFechamento();
  const sel =
    (busca.filial && (await obterFechamentoFilial(busca.filial))) ||
    (await obterFechamentoFilial('Sorriso'))!;
  const situacao = SITUACAO_FECHAMENTO[sel.situacao];
  const verificar =
    busca.verificar === 'alterado' ? 'alterado' : busca.verificar === 'ok' ? 'ok' : null;
  const conferido = sel.pacote.arquivos[1]!;
  const confere = verificar ? verificarArquivoDemo(conferido, verificar === 'alterado') : null;
  const url = (q: { filial: string; verificar?: string }) =>
    `/fechamento?filial=${encodeURIComponent(q.filial)}${q.verificar ? `&verificar=${q.verificar}` : ''}`;
  const r = f.resumoFiliais;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-[32px] font-extrabold text-ink">Fechamento de {f.mes}</h1>
          <p className="text-sm text-muted-foreground">
            {f.totalFiliais} filiais · {f.totalDocumentos} documentos · tempo deste fechamento até
            agora: <strong className="text-foreground">{f.tempoAteAgora}</strong>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <AvisoSimulado />
          <ol aria-label="Etapas do fechamento" className="flex flex-wrap gap-2">
            {f.etapas.map((e) => (
              <li
                key={e.rotulo}
                aria-current={e.estado === 'atual' ? 'step' : undefined}
                className={cx(
                  'rounded-full px-3.5 py-2 text-sm font-bold',
                  e.estado === 'feita' && 'bg-sucesso-suave text-sucesso',
                  e.estado === 'atual' && 'bg-ciano-claro text-ink',
                  e.estado === 'pendente' && 'bg-background font-semibold text-foreground',
                )}
              >
                {e.estado === 'feita' ? '✓ ' : ''}
                {e.rotulo}
              </li>
            ))}
          </ol>
        </div>
      </div>

      <section aria-label="Documentos do mês" className="grid gap-4 md:grid-cols-3">
        <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-white px-5 py-3.5">
          <strong className="text-[30px] tabular-nums text-ink">{f.contadores.xml}</strong>
          <span className="flex flex-col">
            <span className="text-sm font-bold text-ink">NF-e lidas do XML, sem IA</span>
            <span className="text-[13px] text-muted-foreground">
              fornecedor, CNPJ, valor e data vêm do próprio arquivo
            </span>
          </span>
        </div>
        <div className="flex items-center gap-3.5 rounded-2xl border border-border bg-white px-5 py-3.5">
          <strong className="text-[30px] tabular-nums text-ink">{f.contadores.pdf}</strong>
          <span className="flex flex-col">
            <span className="text-sm font-bold text-ia">◆ PDFs lidos por IA</span>
            <span className="text-[13px] text-muted-foreground">
              faturas de locadora sem XML · sempre revisadas
            </span>
          </span>
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3.5 rounded-2xl border border-dashed border-border bg-white px-5 py-3.5 focus-within:ring-2">
          <span aria-hidden="true" className="text-2xl text-primary">
            ⇪
          </span>
          <span className="flex flex-col">
            <span className="text-sm font-bold text-ink">Solte XML ou PDF aqui</span>
            <span className="text-[13px] text-muted-foreground">
              em breve: NF-e baixadas sozinhas pela SEFAZ (certificado A1)
            </span>
          </span>
          <input type="file" accept=".xml,.pdf" multiple className="sr-only" />
        </label>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)_minmax(0,23rem)]">
        <Secao aria-label="Filiais" className="flex flex-col gap-2.5 px-5 py-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-bold text-ink">Filiais</h2>
            <span className="text-[13px] text-muted-foreground">
              {r.pronto} prontas · {r.divergencia} divergências · {r.falta_nf} falta NF
            </span>
          </div>
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="text-left text-muted-foreground">
                <th className="border-b border-border px-1.5 py-2 font-semibold">Filial</th>
                <th className="border-b border-border px-1.5 py-2 font-semibold">XML · PDF</th>
                <th className="border-b border-border px-1.5 py-2 text-right font-semibold">
                  Total
                </th>
                <th className="border-b border-border px-1.5 py-2 font-semibold">Situação</th>
              </tr>
            </thead>
            <tbody>
              {f.filiais.map((x) => {
                const on = x.filial === sel.filial;
                const s = SITUACAO_FECHAMENTO[x.situacao];
                return (
                  <tr
                    key={x.filial}
                    className={cx('border-b border-border/60', on && 'bg-primary/5')}
                  >
                    <td className="px-1.5">
                      <Link
                        href={url({ filial: x.filial })}
                        aria-current={on ? 'true' : undefined}
                        scroll={false}
                        className="inline-flex min-h-11 items-center text-left font-bold text-primary hover:underline"
                      >
                        {x.filial}
                      </Link>
                    </td>
                    <td className="px-1.5 tabular-nums text-foreground">
                      {x.xml} · {x.pdf}
                    </td>
                    <td className="px-1.5 text-right tabular-nums">{formatarMoeda(x.total)}</td>
                    <td className="px-1.5">
                      <StatusBadge tom={s.tom}>{s.rotulo}</StatusBadge>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <span className="mt-auto text-[13px] text-muted-foreground">
            Mostrando {f.filiais.length} de {f.totalFiliais} filiais · clique no nome para ver os
            documentos
          </span>
        </Secao>

        <Secao
          aria-live="polite"
          aria-label={`Documentos de ${sel.filial}`}
          className="flex flex-col gap-3 px-5 py-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-extrabold text-ink">{sel.filial} · documentos</h2>
            <StatusBadge tom={situacao.tom}>{situacao.rotulo}</StatusBadge>
          </div>
          <ul className="flex flex-col gap-2">
            {sel.documentos.map((d) => (
              <li
                key={d.id}
                className="flex flex-col gap-1 rounded-xl border border-border/70 px-3.5 py-2.5"
              >
                <span className="flex flex-wrap items-center justify-between gap-3">
                  <span className="flex flex-wrap items-center gap-2.5">
                    <strong className="text-[15px] text-ink">{d.titulo}</strong>
                    <StatusBadge tom={METODO_DOCUMENTO[d.metodo].tom}>
                      {METODO_DOCUMENTO[d.metodo].rotulo}
                    </StatusBadge>
                  </span>
                  <span className="text-[15px] font-bold tabular-nums">
                    {d.valor === null ? 'conferido' : formatarMoeda(d.valor)}
                  </span>
                </span>
                <span className="text-[13px] text-muted-foreground">{d.meta}</span>
                <span
                  className={cx(
                    'text-xs font-bold',
                    d.conferencia.tom === 'sucesso' && 'text-sucesso',
                    d.conferencia.tom === 'atencao' && 'text-atencao',
                    d.conferencia.tom === 'critico' && 'text-critico',
                  )}
                >
                  {d.conferencia.tom === 'sucesso'
                    ? '✓ '
                    : d.conferencia.tom === 'critico'
                      ? '✗ '
                      : ''}
                  {d.conferencia.texto}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-2 border-t border-border pt-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[15px] font-bold text-ink">
                Rateio automático por centro de custo
              </h3>
              <span className="text-xs text-muted-foreground">{sel.rateio.de}</span>
            </div>
            <ul>
              {sel.rateio.linhas.map((l) => (
                <li
                  key={l.placa}
                  className="grid min-h-9 grid-cols-[110px_minmax(0,1fr)_120px] items-center gap-3 border-b border-border/60 text-sm"
                >
                  <strong className="tracking-wide">{formatarPlaca(l.placa)}</strong>
                  <span className="text-foreground">{l.centroCusto}</span>
                  <span className="text-right font-bold tabular-nums">
                    {formatarMoeda(l.valor)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </Secao>

        <Secao aria-labelledby="pacote-titulo" className="flex flex-col gap-3 px-5 py-4">
          <h2 id="pacote-titulo" className="text-lg font-extrabold text-ink">
            Pacote verificável · {sel.filial}
          </h2>
          <div className="flex items-center gap-3.5">
            <QrIlustrativo
              semente={sementeDe(sel.filial)}
              rotulo="QR de verificação do pacote (ilustrativo)"
            />
            <span className="text-[13px] leading-relaxed text-foreground">
              Impresso na capa do PDF. Abre uma página com o hash de cada arquivo, data, filial e
              autor, sem dados de condutores.
            </span>
          </div>
          <ul aria-label="Hashes SHA-256 dos arquivos" className="flex flex-col text-[13px]">
            {sel.pacote.arquivos.map((a) => (
              <li
                key={a.nome}
                className="flex min-h-[30px] items-center justify-between gap-2.5 border-b border-border/60"
              >
                <span className="truncate text-foreground">{a.nome}</span>
                <span title={`sha256:${a.sha256}`} className="font-mono font-bold tabular-nums">
                  {hashCurto(a.sha256)}
                </span>
              </li>
            ))}
          </ul>
          <span className="text-xs text-muted-foreground">
            Assinado em {sel.pacote.assinadoEm} · {sel.pacote.assinadoPor}
          </span>
          <nav aria-label="Conferir um arquivo (demonstração)" className="grid grid-cols-2 gap-2">
            {(
              [
                ['ok', 'Conferir o original'],
                ['alterado', 'Conferir arquivo alterado'],
              ] as const
            ).map(([v, rotulo]) => (
              <Link
                key={v}
                href={url({ filial: sel.filial, verificar: v })}
                aria-current={verificar === v ? 'true' : undefined}
                scroll={false}
                className={cx(
                  cn(buttonVariants({ variant: 'outline' }), 'text-sm'),
                  verificar === v && 'border-2 border-primary bg-primary/5',
                )}
              >
                {rotulo}
              </Link>
            ))}
          </nav>
          {confere !== null && (
            <p
              role="status"
              className={cx(
                'rounded-lg px-3 py-2.5 text-[13px] font-semibold leading-relaxed',
                confere ? 'bg-sucesso-suave text-sucesso' : 'bg-critico-suave text-critico',
              )}
            >
              {confere
                ? `✓ Confere: o SHA-256 de ${conferido.nome} é igual ao registrado em ${sel.pacote.assinadoEm}.`
                : `✗ Não confere: o SHA-256 de ${conferido.nome} é diferente do registrado. Ele foi alterado depois da assinatura.`}
            </p>
          )}
          <button type="button" className={cn(buttonVariants(), 'mt-auto min-h-12')}>
            Assinar e enviar {r.pronto} pacotes prontos
          </button>
        </Secao>
      </div>
    </>
  );
}
