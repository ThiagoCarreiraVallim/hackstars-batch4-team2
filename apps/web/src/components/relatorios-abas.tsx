// Quatro abas do relatório gerencial (dados fictícios). Server Components, sem estado.
import type { ReactNode } from 'react';
import {
  Card,
  CardDescription,
  CardTitle,
  KpiCard,
  OrigemBadge,
  StatusBadge,
  cx,
  type Tom,
} from '@frota/ui';
import {
  META_CHECKLIST,
  tomChecklist,
  tomMeta,
  type Bloqueio,
  type LinhaFilial,
  type Relatorio,
} from '@/lib/dados';
import {
  formatarDataHora,
  formatarKm,
  formatarMoeda,
  formatarPercentual,
  formatarPlaca,
} from '@/lib/formatar';

const moeda2 = (v: number) =>
  v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: 2 });

function Barra({ fracao, classe = 'bg-primary' }: { fracao: number; classe?: string }) {
  const w = Math.max(0, Math.min(1, fracao)) * 100;
  return (
    <span className="block h-2 w-full rounded-full bg-background" aria-hidden="true">
      <span className={cx('block h-2 rounded-full', classe)} style={{ width: `${w}%` }} />
    </span>
  );
}

function Origens({ itens }: { itens: Parameters<typeof OrigemBadge>[0][] }) {
  return (
    <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
      {itens.map((o) => (
        <OrigemBadge key={o.origem + (o.atualizado ?? '')} {...o} />
      ))}
    </p>
  );
}

function StatTile({
  rotulo,
  valor,
  variacao,
  tom,
}: {
  rotulo: string;
  valor: ReactNode;
  variacao?: string;
  tom?: Tom;
}) {
  return <KpiCard rotulo={rotulo} valor={valor} destaque={variacao} tom={tom} />;
}
function CardCabecalho({ titulo, descricao }: { titulo: string; descricao?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <CardTitle>{titulo}</CardTitle>
      {descricao && <CardDescription>{descricao}</CardDescription>}
    </div>
  );
}
const th = 'border-b border-border px-2 py-2.5 font-semibold';

export function AbaGastos({ r }: { r: Relatorio }) {
  const t = r.total;
  const maxSerie = Math.max(...r.serie.map((s) => s.combustivel + s.manutencao + s.locacao));
  const cats = [
    { id: 'combustivel', rotulo: 'Combustível', valor: t.combustivel, classe: 'bg-primary' },
    { id: 'manutencao', rotulo: 'Manutenção', valor: t.manutencao, classe: 'bg-accent' },
    { id: 'locacao', rotulo: 'Locação', valor: t.locacao, classe: 'bg-info' },
  ] as const;
  return (
    <>
      <section
        aria-label="Gastos por categoria"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatTile rotulo="Gasto total" valor={formatarMoeda(t.gasto)} variacao={r.rotuloPeriodo} />
        {cats.map((c) => (
          <StatTile
            key={c.id}
            rotulo={c.rotulo}
            valor={formatarMoeda(c.valor)}
            variacao={`${formatarPercentual(t.gasto ? c.valor / t.gasto : 0)} do total`}
          />
        ))}
      </section>
      <Card className="px-6">
        <CardCabecalho
          titulo="Evolução do gasto"
          descricao="Combustível, manutenção e locação por faixa do período."
        />
        <ul className="grid grid-cols-6 items-end gap-3">
          {r.serie.map((s) => {
            const total = s.combustivel + s.manutencao + s.locacao;
            return (
              <li key={s.rotulo} className="flex flex-col items-center gap-2">
                <span className="text-xs font-semibold text-ink tabular-nums">
                  {formatarMoeda(total)}
                </span>
                <span
                  className="flex h-40 w-full max-w-16 flex-col-reverse overflow-hidden rounded-t-md"
                  role="img"
                  aria-label={`${s.rotulo}: ${formatarMoeda(total)}`}
                >
                  {cats.map((c) => (
                    <span
                      key={c.id}
                      className={c.classe}
                      style={{ height: `${(s[c.id] / maxSerie) * 100}%` }}
                    />
                  ))}
                </span>
                <span className="text-xs text-muted">{s.rotulo}</span>
              </li>
            );
          })}
        </ul>
        <p className="mt-4 flex flex-wrap gap-4 text-xs text-muted">
          {cats.map((c) => (
            <span key={c.id} className="inline-flex items-center gap-1.5">
              <span className={cx('size-3 rounded-sm', c.classe)} aria-hidden="true" />
              {c.rotulo}
            </span>
          ))}
        </p>
        <Origens
          itens={[
            { origem: 'prime', atualizado: 'combustível · cartão' },
            { origem: 'manual', atualizado: 'manutenção · OS' },
            { origem: 'fatura', atualizado: 'locação · locadoras' },
          ]}
        />
      </Card>
    </>
  );
}

export function AbaFiliais({ r }: { r: Relatorio }) {
  const max = Math.max(...r.linhas.map((l) => l.gasto), 1);
  return (
    <Card className="px-6">
      <CardCabecalho
        titulo="Comparativo por filial"
        descricao="Ordenado pelo maior gasto. % da meta acima de 100 % = gastou mais que o previsto."
      />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] border-collapse text-sm">
          <caption className="sr-only">Gastos e indicadores por filial</caption>
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className={th}>
                Filial
              </th>
              {['Veículos', 'Combustível', 'Manutenção', 'Locação', 'Total', 'R$/km'].map((c) => (
                <th key={c} scope="col" className={cx(th, 'text-right')}>
                  {c}
                </th>
              ))}
              <th scope="col" className={cx(th, 'w-40')}>
                Gasto relativo
              </th>
              <th scope="col" className={cx(th, 'text-right')}>
                % da meta
              </th>
            </tr>
          </thead>
          <tbody>
            {r.linhas.map((l) => (
              <tr key={l.filial} className="border-b border-border/60 last:border-b-0">
                <th scope="row" className="px-2 py-2.5 text-left font-semibold text-ink">
                  {l.filial}
                </th>
                <td className="px-2 py-2.5 text-right tabular-nums">{l.veiculos}</td>
                <td className="px-2 py-2.5 text-right tabular-nums">
                  {formatarMoeda(l.combustivel)}
                </td>
                <td className="px-2 py-2.5 text-right tabular-nums">
                  {formatarMoeda(l.manutencao)}
                </td>
                <td className="px-2 py-2.5 text-right tabular-nums">{formatarMoeda(l.locacao)}</td>
                <td className="px-2 py-2.5 text-right font-bold tabular-nums">
                  {formatarMoeda(l.gasto)}
                </td>
                <td className="px-2 py-2.5 text-right tabular-nums">{moeda2(l.custoKm)}</td>
                <td className="px-2 py-2.5">
                  <Barra fracao={l.gasto / max} />
                </td>
                <td className="px-2 py-2.5 text-right">
                  <StatusBadge tom={l.tom}>{formatarPercentual(l.pctMeta)}</StatusBadge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Indicador({
  titulo,
  realizado,
  meta,
  pct,
  tom,
  detalhe,
}: {
  titulo: string;
  realizado: string;
  meta: string;
  pct: number;
  tom: ReturnType<typeof tomMeta>;
  detalhe: string;
}) {
  const classe = { sucesso: 'bg-sucesso', atencao: 'bg-atencao', critico: 'bg-critico' } as Record<
    string,
    string
  >;
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border p-4">
      <span className="flex items-center justify-between gap-2">
        <strong className="text-ink">{titulo}</strong>
        <StatusBadge tom={tom}>{formatarPercentual(pct)} da meta</StatusBadge>
      </span>
      <span className="text-2xl font-bold text-ink tabular-nums">{realizado}</span>
      <Barra fracao={pct / 1.3} classe={classe[tom] ?? 'bg-primary'} />
      <span className="text-xs text-muted">
        Meta: {meta} · {detalhe}
      </span>
    </li>
  );
}

export function AbaMetas({ r }: { r: Relatorio }) {
  const t = r.total;
  // Meta por categoria proporcional à meta total (a meta é definida pelo gasto total).
  const parte = (v: number) => (t.gasto ? v / t.gasto : 0);
  const pctComb = t.meta ? t.combustivel / (t.meta * parte(t.combustivel)) : 0;
  const pctManut = t.meta ? t.manutencao / (t.meta * parte(t.manutencao)) : 0;
  const pctKm = t.custoKm / t.metaCustoKm;
  const pior = (campo: (l: LinhaFilial) => number, cresce: boolean) =>
    [...r.linhas].sort((a, b) => (cresce ? campo(b) - campo(a) : campo(a) - campo(b)))[0];
  const piorGasto = pior((l) => l.pctMeta, true);
  const piorChk = pior((l) => l.checklistEmDia, false);
  return (
    <>
      <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Indicador
          titulo="Gastos × meta"
          realizado={formatarMoeda(t.gasto)}
          meta={formatarMoeda(t.meta)}
          pct={t.pctMeta}
          tom={tomMeta(t.pctMeta)}
          detalhe={`${formatarMoeda(t.gasto - t.meta)} de desvio`}
        />
        <Indicador
          titulo="Combustível"
          realizado={formatarMoeda(t.combustivel)}
          meta={formatarMoeda(t.meta * parte(t.combustivel))}
          pct={pctComb}
          tom={tomMeta(pctComb)}
          detalhe={`${formatarPercentual(parte(t.combustivel))} do gasto`}
        />
        <Indicador
          titulo="Manutenção"
          realizado={formatarMoeda(t.manutencao)}
          meta={formatarMoeda(t.meta * parte(t.manutencao))}
          pct={pctManut}
          tom={tomMeta(pctManut)}
          detalhe={`${formatarPercentual(parte(t.manutencao))} do gasto`}
        />
        <Indicador
          titulo="Custo por km"
          realizado={moeda2(t.custoKm)}
          meta={moeda2(t.metaCustoKm)}
          pct={pctKm}
          tom={tomMeta(pctKm)}
          detalhe={`${formatarKm(t.km)} rodados`}
        />
        <li className="flex flex-col gap-2 rounded-xl border border-border p-4">
          <span className="flex items-center justify-between gap-2">
            <strong className="text-ink">Checklist em dia</strong>
            <StatusBadge tom={tomChecklist(t.checklistEmDia)}>
              {t.checklistEmDia >= META_CHECKLIST ? 'Meta atingida' : 'Abaixo da meta'}
            </StatusBadge>
          </span>
          <span className="text-2xl font-bold text-ink tabular-nums">
            {formatarPercentual(t.checklistEmDia)}
          </span>
          <Barra
            fracao={t.checklistEmDia}
            classe={t.checklistEmDia >= META_CHECKLIST ? 'bg-sucesso' : 'bg-atencao'}
          />
          <span className="text-xs text-muted">
            Meta: {formatarPercentual(META_CHECKLIST)} dos veículos · {t.veiculos} veículos
          </span>
        </li>
        <li className="flex flex-col gap-2 rounded-xl bg-background p-4 text-sm">
          <strong className="text-ink">Pontos de atenção</strong>
          {piorGasto && (
            <span>
              Maior estouro de meta: <strong>{piorGasto.filial}</strong> (
              {formatarPercentual(piorGasto.pctMeta)})
            </span>
          )}
          {piorChk && (
            <span>
              Menor checklist em dia: <strong>{piorChk.filial}</strong> (
              {formatarPercentual(piorChk.checklistEmDia)})
            </span>
          )}
        </li>
      </ul>
      <Card className="px-6">
        <CardCabecalho
          titulo="Resultado por filial"
          descricao="Gasto × meta, custo por km e checklist em dia."
        />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-sm">
            <caption className="sr-only">Metas e resultados por filial</caption>
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className={th}>
                  Filial
                </th>
                {['Gasto', 'Meta', '% da meta', 'R$/km', 'Checklist em dia'].map((c) => (
                  <th key={c} scope="col" className={cx(th, 'text-right')}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {r.linhas.map((l) => (
                <tr key={l.filial} className="border-b border-border/60 last:border-b-0">
                  <th scope="row" className="px-2 py-2.5 text-left font-semibold text-ink">
                    {l.filial}
                  </th>
                  <td className="px-2 py-2.5 text-right tabular-nums">{formatarMoeda(l.gasto)}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{formatarMoeda(l.meta)}</td>
                  <td className="px-2 py-2.5 text-right">
                    <StatusBadge tom={l.tom}>{formatarPercentual(l.pctMeta)}</StatusBadge>
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{moeda2(l.custoKm)}</td>
                  <td className="px-2 py-2.5 text-right">
                    <StatusBadge tom={tomChecklist(l.checklistEmDia)}>
                      {formatarPercentual(l.checklistEmDia)}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Origens
          itens={[
            { origem: 'manual', atualizado: 'metas · planilha de custo operacional' },
            { origem: 'mobi7', atualizado: 'km rodados' },
            { origem: 'checklist', atualizado: 'F03' },
          ]}
        />
      </Card>
    </>
  );
}

function LinhaBloqueio({ b }: { b: Bloqueio }) {
  return (
    <tr className="border-b border-border/60 last:border-b-0">
      <th scope="row" className="px-2 py-2.5 text-left font-semibold text-ink">
        {formatarPlaca(b.placa)}
      </th>
      <td className="px-2 py-2.5">{b.filial}</td>
      <td className="px-2 py-2.5">{b.motivo}</td>
      <td className="px-2 py-2.5 tabular-nums">{formatarDataHora(b.bloqueadoEm)}</td>
      <td className="px-2 py-2.5 text-right tabular-nums">{b.horas.toLocaleString('pt-BR')} h</td>
      <td className="px-2 py-2.5 text-right">
        {b.liberadoEm ? (
          <StatusBadge tom="sucesso">Liberado</StatusBadge>
        ) : (
          <StatusBadge tom="critico">Bloqueado</StatusBadge>
        )}
      </td>
    </tr>
  );
}

export function AbaBloqueios({ r }: { r: Relatorio }) {
  const abertos = r.bloqueios.filter((b) => !b.liberadoEm).length;
  const media = r.bloqueios.length
    ? r.bloqueios.reduce((t, b) => t + b.horas, 0) / r.bloqueios.length
    : 0;
  const maxMotivo = Math.max(...r.motivosBloqueio.map((m) => m.total), 1);
  return (
    <>
      <section aria-label="Indicadores de bloqueio" className="grid gap-4 sm:grid-cols-3">
        <StatTile
          rotulo="Bloqueios no período"
          valor={r.bloqueios.length}
          variacao={r.rotuloPeriodo}
        />
        <StatTile
          rotulo="Ainda bloqueados"
          valor={abertos}
          variacao={abertos ? 'aguardando checklist ou regularização' : 'nenhum'}
          tom={abertos ? 'critico' : 'sucesso'}
        />
        <StatTile
          rotulo="Tempo médio até liberar"
          valor={`${media.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} h`}
        />
      </section>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <Card className="px-6">
          <CardCabecalho
            titulo="Bloqueios de abastecimento"
            descricao="Veículos bloqueados no Prime e quando foram liberados (F04)."
          />
          {r.bloqueios.length === 0 ? (
            <p className="text-sm text-muted">Nenhum bloqueio neste período.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[700px] border-collapse text-sm">
                <caption className="sr-only">Bloqueios no período</caption>
                <thead>
                  <tr className="text-left text-muted">
                    {['Placa', 'Filial', 'Motivo', 'Bloqueado em'].map((c) => (
                      <th key={c} scope="col" className={th}>
                        {c}
                      </th>
                    ))}
                    <th scope="col" className={cx(th, 'text-right')}>
                      Duração
                    </th>
                    <th scope="col" className={cx(th, 'text-right')}>
                      Situação
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {r.bloqueios.slice(0, 30).map((b) => (
                    <LinhaBloqueio key={b.id} b={b} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.bloqueios.length > 30 && (
            <p className="mt-3 text-xs text-muted">
              Mostrando os 30 mais recentes de {r.bloqueios.length}.
            </p>
          )}
          <Origens itens={[{ origem: 'prime', atualizado: 'bloqueios · F04' }]} />
        </Card>
        <Card className="px-6">
          <CardCabecalho titulo="Por motivo" />
          <ul className="flex flex-col gap-3">
            {r.motivosBloqueio.map((m) => (
              <li key={m.motivo} className="flex flex-col gap-1">
                <span className="flex justify-between gap-2 text-sm">
                  <span>{m.motivo}</span>
                  <strong className="tabular-nums">{m.total}</strong>
                </span>
                <Barra fracao={m.total / maxMotivo} />
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
