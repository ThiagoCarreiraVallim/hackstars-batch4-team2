// Conciliação de km (F06) com os dados de GET /conciliacao: resumo, tabela por veículo e painel
// do veículo escolhido (barras das fontes, o que pode explicar e a aprovação do desvio).
// Server Component; a escolha do veículo, do mês e do filtro vão na URL (os links mantêm o
// filtro global do topo).
import {
  EstadoVazio,
  KpiCard,
  OrigemBadge,
  PaginaCabecalho,
  Secao,
  StatusBadge,
  buttonVariants,
  cx,
} from '@frota/ui';
import Link from 'next/link';
import { FormAcao } from '@/components/form-acao';
import type { EstadoForm } from '@/lib/estado-form';
import { FILTRO_GLOBAL_VAZIO, comFiltroGlobal } from '@/lib/filtro-global/estado';
import { formatarDataHora, formatarKm, formatarNumero, formatarPlaca } from '@/lib/formatar';
import {
  ROTULO_STATUS,
  barrasConciliacao,
  explicacoes,
  filtrarConciliacao,
  pendente,
  tomDesvio,
  type Conciliacao,
  type FiltrosConciliacao,
  type LinhaConciliacao,
} from '@/lib/conciliacao/tela';
import { rotuloMesLongo } from '@/lib/painel/periodo';

const pct = (v: number | null) =>
  v === null ? '—' : `${v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;
const kmOuTraco = (v: number | null) => (v === null ? '—' : formatarNumero(v));

export interface TelaConciliacaoProps {
  dados: Conciliacao;
  filtros: FiltrosConciliacao;
  meses: string[];
  podeAprovar: boolean;
  acaoAprovar: (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;
}

function href(f: FiltrosConciliacao, mudar: Partial<FiltrosConciliacao>) {
  const q = { ...f, ...mudar };
  const p = new URLSearchParams({ mes: q.mes });
  if (!q.soDesvios) p.set('todos', '1');
  if (q.placa) p.set('placa', q.placa);
  return comFiltroGlobal(`/conciliacao?${p}`, q.global ?? FILTRO_GLOBAL_VAZIO);
}

function Detalhe({
  l,
  dados,
  podeAprovar,
  acaoAprovar,
}: {
  l: LinhaConciliacao;
  dados: Conciliacao;
  podeAprovar: boolean;
  acaoAprovar: TelaConciliacaoProps['acaoAprovar'];
}) {
  return (
    <Secao aria-label={`Detalhe de ${formatarPlaca(l.placa)}`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-[22px] font-extrabold text-ink">{formatarPlaca(l.placa)}</h2>
        <span className="text-sm text-muted-foreground">
          {l.filial} · {l.departamento} · maior desvio {pct(l.maiorDesvioPct)}
        </span>
        <span>
          <StatusBadge tom={l.status === 'divergente' ? 'atencao' : 'neutro'}>
            {ROTULO_STATUS[l.status]}
          </StatusBadge>
        </span>
      </div>
      <ul className="flex flex-col gap-3.5">
        {barrasConciliacao(l).map((b) => (
          <li key={b.rotulo} className="flex flex-col gap-1.5">
            <span className="flex justify-between gap-2 text-sm">
              <span className="text-foreground">{b.rotulo}</span>
              <strong className="tabular-nums">
                {b.km === null ? 'sem dado' : formatarKm(b.km)}
              </strong>
            </span>
            <span aria-hidden="true" className="h-5 rounded-r bg-background">
              <span className="block h-5 rounded-r bg-primary" style={{ width: `${b.largura}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-1.5 rounded-xl bg-atencao-suave px-4 py-3.5">
        <strong className="text-[15px] text-atencao">O que pode explicar</strong>
        {explicacoes(l).map((e) => (
          <p key={e} className="text-sm leading-relaxed text-foreground">
            {e}
          </p>
        ))}
      </div>
      <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Fontes: <OrigemBadge origem="prime" atualizado="abastecimentos" />
        {l.fontesRastreador.map((f) => {
          const fonte = dados.fontes.find((x) => x.fonte === f);
          return (
            <OrigemBadge
              key={f}
              origem={f === 'sigasul' ? 'sigasul' : 'mobi7'}
              atualizado={
                fonte?.importadoEm ? `importado ${formatarDataHora(fonte.importadoEm)}` : undefined
              }
            />
          );
        })}
        {l.ordensServico > 0 && (
          <OrigemBadge origem="manual" atualizado={`${l.ordensServico} OS de serviço`} />
        )}
      </p>
      {l.aprovacao ? (
        <div role="status" className="rounded-xl bg-sucesso-suave px-4 py-3 text-sm text-sucesso">
          <strong>Desvio aprovado</strong> em {formatarDataHora(l.aprovacao.aprovadoEm)}:{' '}
          <span className="text-foreground">{l.aprovacao.justificativa}</span>
        </div>
      ) : (
        pendente(l) &&
        podeAprovar && (
          <FormAcao
            acao={acaoAprovar}
            botao="Aprovar desvio"
            rotulos={{ justificativa: 'Justificativa' }}
          >
            <input type="hidden" name="veiculo_id" value={l.veiculoId} />
            <input type="hidden" name="mes" value={dados.mes} />
            <input type="hidden" name="tolerancia_pct" value={dados.toleranciaPct} />
            <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
              Por que o desvio está certo?
              <textarea
                name="justificativa"
                required
                minLength={5}
                maxLength={500}
                rows={3}
                className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-normal"
              />
            </label>
          </FormAcao>
        )
      )}
      <div className="mt-auto flex flex-wrap gap-2.5">
        <Link href="/chamados" className={buttonVariants()}>
          Abrir chamado de verificação
        </Link>
        <Link href={`/veiculos/${l.veiculoId}`} className={buttonVariants({ variant: 'outline' })}>
          Ver ficha
        </Link>
      </div>
    </Secao>
  );
}

export function TelaConciliacao({
  dados,
  filtros,
  meses,
  podeAprovar,
  acaoAprovar,
}: TelaConciliacaoProps) {
  const linhas = filtrarConciliacao(dados.linhas, filtros.soDesvios);
  const sel = linhas.find((l) => l.placa === filtros.placa) ?? linhas[0] ?? null;
  const r = dados.resumo;
  const tol = dados.toleranciaPct;
  return (
    <>
      <PaginaCabecalho
        titulo={`Conciliação de km · ${rotuloMesLongo(dados.mes)}`}
        subtitulo="Abastecido (Prime) × rastreado (Mobi7/SigaSul) × faturado ao cliente (OS de serviço)"
        acoes={
          <Link
            href={href(filtros, { soDesvios: !filtros.soDesvios, placa: undefined })}
            aria-pressed={filtros.soDesvios}
            className={cx(
              buttonVariants({ variant: 'outline' }),
              filtros.soDesvios && 'border-ink bg-ink text-white hover:bg-ink',
            )}
          >
            Só desvios pendentes acima de {tol}%
          </Link>
        }
      />
      <nav aria-label="Mês" className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1">
        {meses.map((m) => (
          <Link
            key={m}
            href={href(filtros, { mes: m, placa: undefined })}
            aria-current={m === dados.mes ? 'true' : undefined}
            className={cx(
              'inline-flex min-h-11 items-center rounded-md px-4 text-sm whitespace-nowrap',
              m === dados.mes
                ? 'bg-ink font-bold text-white'
                : 'font-semibold text-muted-foreground',
            )}
          >
            {rotuloMesLongo(m)}
          </Link>
        ))}
      </nav>

      {dados.linhas.length === 0 ? (
        <EstadoVazio
          titulo="Sem dados de km neste mês."
          descricao="Importe o CSV do rastreador (Mobi7 ou SigaSul) em Importação. A conciliação usa também o km dos abastecimentos do Prime e das OS de serviço."
          acao={
            <Link href="/importacao" className={buttonVariants({ variant: 'outline' })}>
              Ir para Importação
            </Link>
          }
        />
      ) : (
        <>
          <section aria-label="Resumo" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <KpiCard
              rotulo="Km rastreados"
              valor={formatarNumero(r.kmRastreado)}
              destaque={`${r.veiculosComDados} veículos com dados para comparar`}
            />
            <KpiCard
              rotulo="Km faturados em OS"
              valor={formatarNumero(r.kmFaturado)}
              destaque="OS de serviço ao cliente"
            />
            <KpiCard
              rotulo="Km rastreado sem OS"
              valor={formatarNumero(r.kmSemOs)}
              destaque="nos veículos com OS no mês · possível cobrança não feita"
              tom={r.kmSemOs > 0 ? 'atencao' : undefined}
            />
            <KpiCard
              rotulo="Desvios pendentes"
              valor={String(r.veiculosComDesvio)}
              destaque={`acima de ${tol}% · ${r.aprovados} já aprovados`}
              tom={r.veiculosComDesvio > 0 ? 'critico' : 'sucesso'}
            />
          </section>

          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_480px]">
            <Secao className="overflow-x-auto px-6 py-5">
              <table className="w-full border-collapse text-sm tabular-nums">
                <caption className="sr-only">
                  Conciliação por veículo
                  {filtros.soDesvios ? `, só desvios pendentes acima de ${tol}%` : ''}
                </caption>
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="border-b border-border px-2 py-2.5 font-semibold">Placa</th>
                    <th className="border-b border-border px-2 py-2.5 font-semibold">
                      Filial · depto
                    </th>
                    {['Abastecido', 'Rastreado', 'Faturado', 'Maior desvio %'].map((c) => (
                      <th
                        key={c}
                        className="border-b border-border px-2 py-2.5 text-right font-semibold"
                      >
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {linhas.map((l) => {
                    const on = l.placa === sel?.placa;
                    return (
                      <tr
                        key={l.veiculoId}
                        className={cx('border-b border-border/60', on && 'bg-primary/5')}
                      >
                        <td className="px-2">
                          <Link
                            href={href(filtros, { placa: l.placa })}
                            aria-current={on ? 'true' : undefined}
                            scroll={false}
                            className="inline-flex min-h-11 items-center font-bold text-primary hover:underline"
                          >
                            {formatarPlaca(l.placa)}
                          </Link>
                        </td>
                        <td className="px-2">
                          {l.filial} · {l.departamento}
                        </td>
                        <td className="px-2 text-right">{kmOuTraco(l.kmAbastecido)}</td>
                        <td className="px-2 text-right">{kmOuTraco(l.kmRastreado)}</td>
                        <td className="px-2 text-right">{kmOuTraco(l.kmFaturado)}</td>
                        <td className="px-2 text-right">
                          <StatusBadge
                            tom={l.aprovacao ? 'sucesso' : tomDesvio(l.maiorDesvioPct, tol)}
                          >
                            {pct(l.maiorDesvioPct)}
                            {l.aprovacao ? ' · aprovado' : ''}
                          </StatusBadge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {linhas.length === 0 && (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  Nenhum desvio pendente.{' '}
                  <Link
                    href={href(filtros, { soDesvios: false })}
                    className="text-primary underline"
                  >
                    Ver todos os veículos
                  </Link>
                </p>
              )}
            </Secao>
            {sel && (
              <Detalhe l={sel} dados={dados} podeAprovar={podeAprovar} acaoAprovar={acaoAprovar} />
            )}
          </div>
        </>
      )}
    </>
  );
}
