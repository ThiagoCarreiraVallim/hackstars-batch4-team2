// Telão da operação (#91): KPIs e exceções do painel, checklist semanal, chamados abertos e
// gasto do mês, todos da API. Cada bloco mostra o próprio erro sem derrubar os outros.
import { cx } from '@frota/ui';
import type { ReactNode } from 'react';
import { formatarDataHora, formatarMoeda, formatarPlaca } from '@/lib/formatar';
import type {
  Bloco,
  ChamadosResumoTelao,
  ChecklistsTelao,
  DadosTelao,
  GastosTelao,
  PainelTelao,
  TomTelao,
} from '@/lib/telao';

const TOM: Record<TomTelao, string> = {
  sucesso: 'bg-sucesso-suave text-sucesso',
  atencao: 'bg-atencao-suave text-atencao',
  critico: 'bg-critico-suave text-critico',
  info: 'bg-info-suave text-info',
  neutro: 'bg-white/10 text-white',
  ia: 'bg-white/10 text-white',
};

function Cartao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section
      aria-label={titulo}
      className="flex min-h-0 flex-col gap-4 rounded-3xl bg-white px-7 py-6 text-ink"
    >
      <h2 className="text-lg font-bold tracking-widest text-muted-foreground uppercase">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

function ComBloco<T>({ bloco, children }: { bloco: Bloco<T>; children: (d: T) => ReactNode }) {
  if (!bloco.ok)
    return (
      <p role="alert" className="text-lg text-critico">
        Não foi possível carregar: {bloco.erro}
      </p>
    );
  return <>{children(bloco.dados)}</>;
}

function Kpis({ painel }: { painel: PainelTelao }) {
  if (painel.kpis.length === 0)
    return <p className="text-xl text-white/80">Sem indicadores no seu escopo.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      {painel.kpis.map((k) => (
        <div key={k.rotulo} className="flex flex-col gap-1.5 rounded-[20px] bg-primary px-6 py-5">
          <span className="text-base font-bold tracking-widest text-white/80 uppercase">
            {k.rotulo}
          </span>
          <span className="text-5xl leading-none font-extrabold tabular-nums">{k.valor}</span>
          <span
            className={cx('w-fit rounded-full px-2.5 py-0.5 text-[15px] font-bold', TOM[k.tom])}
          >
            {k.variacao}
          </span>
        </div>
      ))}
    </div>
  );
}

const ROTULO_STATUS: { status: keyof ChecklistsTelao['porStatus']; rotulo: string }[] = [
  { status: 'entregue', rotulo: 'Entregues' },
  { status: 'pendente', rotulo: 'Pendentes' },
  { status: 'vence_24h', rotulo: 'Vencem em 24 h' },
  { status: 'em_aprovacao', rotulo: 'Em aprovação' },
  { status: 'bloqueado', rotulo: 'Bloqueados' },
];

function Checklists({ c }: { c: ChecklistsTelao }) {
  if (c.total === 0) return <p className="text-xl">Nenhum veículo no seu escopo.</p>;
  return (
    <>
      <p className="text-6xl font-extrabold tabular-nums">
        {c.porStatus.entregue}
        <span className="text-2xl font-bold text-muted-foreground"> de {c.total} entregues</span>
      </p>
      <dl className="grid grid-cols-2 gap-2 text-lg">
        {ROTULO_STATUS.filter((s) => s.status !== 'entregue').map((s) => (
          <div
            key={s.status}
            className="flex justify-between gap-2 rounded-xl bg-background px-3 py-2"
          >
            <dt>{s.rotulo}</dt>
            <dd
              className={cx(
                'font-extrabold tabular-nums',
                s.status === 'bloqueado' && c.porStatus.bloqueado > 0 && 'text-critico',
              )}
            >
              {c.porStatus[s.status]}
            </dd>
          </div>
        ))}
      </dl>
      {c.bloqueados.length > 0 && (
        <p className="text-lg">
          <strong className="text-critico">Bloqueados no Prime:</strong>{' '}
          {c.bloqueados.slice(0, 8).map(formatarPlaca).join(', ')}
          {c.bloqueados.length > 8 ? ` e mais ${c.bloqueados.length - 8}` : ''}
        </p>
      )}
    </>
  );
}

function Chamados({ c }: { c: ChamadosResumoTelao }) {
  return (
    <>
      <p className="text-6xl font-extrabold tabular-nums">
        {c.abertos}
        <span className="text-2xl font-bold text-muted-foreground">
          {' '}
          abertos · {c.atrasados} fora do prazo
        </span>
      </p>
      {c.recentes.length === 0 ? (
        <p className="text-xl">Nenhum chamado aberto.</p>
      ) : (
        <ol className="flex flex-col gap-2 text-lg">
          {c.recentes.map((x) => (
            <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                <strong className="tabular-nums">{x.protocolo}</strong>
                {x.placa ? ` · ${formatarPlaca(x.placa)}` : ''} · {x.categoria}
              </span>
              <span
                className={cx(
                  'rounded-full px-2.5 py-0.5 text-sm font-bold',
                  x.atrasado ? TOM.critico : x.etapa === 'novo' ? TOM.info : TOM.atencao,
                )}
              >
                {x.atrasado ? 'atrasado' : x.etapa === 'novo' ? 'novo' : 'em tratamento'}
              </span>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}

function Gastos({ g }: { g: GastosTelao }) {
  const itens = [
    { rotulo: 'Combustível', valor: g.combustivel },
    { rotulo: 'Manutenção', valor: g.manutencao },
    { rotulo: 'Locação', valor: g.locacao },
  ];
  return (
    <>
      <p className="text-5xl font-extrabold tabular-nums">{formatarMoeda(g.total)}</p>
      <dl className="flex flex-col gap-2 text-lg">
        {itens.map((i) => (
          <div
            key={i.rotulo}
            className="flex justify-between gap-2 rounded-xl bg-background px-3 py-2"
          >
            <dt>{i.rotulo}</dt>
            <dd className="font-bold tabular-nums">{formatarMoeda(i.valor)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function PainelTelaoView({ dados }: { dados: DadosTelao }) {
  const mesGastos = dados.gastos.ok ? ` · ${dados.gastos.dados.rotuloMes}` : '';
  return (
    <div className="flex flex-1 flex-col gap-6">
      <ComBloco bloco={dados.painel}>{(p) => <Kpis painel={p} />}</ComBloco>
      <div className="grid gap-6 xl:grid-cols-3">
        <Cartao titulo="Checklist semanal">
          <ComBloco bloco={dados.checklists}>{(c) => <Checklists c={c} />}</ComBloco>
        </Cartao>
        <Cartao titulo="Chamados">
          <ComBloco bloco={dados.chamados}>{(c) => <Chamados c={c} />}</ComBloco>
        </Cartao>
        <Cartao titulo={`Gasto do mês${mesGastos}`}>
          <ComBloco bloco={dados.gastos}>{(g) => <Gastos g={g} />}</ComBloco>
        </Cartao>
      </div>
      {dados.painel.ok && (
        <section
          aria-label="Exceções do dia"
          className="flex flex-col gap-2 rounded-[20px] border border-white/20 px-6 py-4"
        >
          <h2 className="text-[15px] font-bold tracking-widest text-white/80 uppercase">
            O que resolver hoje
          </h2>
          {dados.painel.dados.excecoes.length === 0 ? (
            <p className="text-lg">Nenhuma exceção no momento.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {dados.painel.dados.excecoes.slice(0, 6).map((e) => (
                <li key={e.id} className="flex items-baseline gap-3 text-lg leading-snug">
                  <span
                    className={cx(
                      'shrink-0 rounded-full px-2.5 py-0.5 text-sm font-bold',
                      TOM[e.tom],
                    )}
                  >
                    {e.rotulo}
                  </span>
                  <span>{e.texto}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <p className="text-[15px] text-white/80">
        Atualizado em {formatarDataHora(dados.atualizadoEm)} · dados da API no seu escopo.
      </p>
    </div>
  );
}
