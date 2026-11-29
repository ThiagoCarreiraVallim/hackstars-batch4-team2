// Fechamento mensal (F05) com os dados de GET /fechamentos: situação de cada filial, totais do
// mês (Prime, faturas das locadoras, notas do financeiro local), pendências e o pacote com
// SHA-256. Fechar e reabrir são Server Actions passadas pela página. Server Component. Os links
// mantêm o filtro global do topo; a filial aberta no painel vai em `?selecionada=`.
import { EstadoVazio, Secao, StatusBadge, buttonVariants, cx } from '@frota/ui';
import Link from 'next/link';
import { FormAcao } from '@/components/form-acao';
import type { EstadoForm } from '@/lib/estado-form';
import { FILTRO_GLOBAL_VAZIO, comFiltroGlobal } from '@/lib/filtro-global/estado';
import {
  SITUACAO_FECHAMENTO,
  SITUACOES,
  filialSelecionada,
  hashCurto,
  type Fechamento,
  type FiltrosFechamento,
  type LinhaFechamento,
} from '@/lib/fechamento/tela';
import { formatarDataHora, formatarMoeda } from '@/lib/formatar';
import { rotuloMesLongo } from '@/lib/painel/periodo';

type Acao = (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;

export interface TelaFechamentoProps {
  dados: Fechamento;
  filtros: FiltrosFechamento;
  meses: string[];
  podeFechar: boolean;
  podeReabrir: boolean;
  acaoFechar: Acao;
  acaoReabrir: Acao;
}

function href(f: FiltrosFechamento, mes: string, selecionada?: string) {
  const q = new URLSearchParams({ mes });
  if (selecionada) q.set('selecionada', selecionada);
  return comFiltroGlobal(`/fechamento?${q}`, f.global ?? FILTRO_GLOBAL_VAZIO);
}
const fechado = (l: LinhaFechamento) => l.situacao === 'assinado' || l.situacao === 'enviado';

function Campo({ nome, rotulo }: { nome: string; rotulo: string }) {
  return (
    <label className="flex flex-col gap-1.5 text-sm font-semibold text-ink">
      {rotulo}
      <textarea
        name={nome}
        required
        minLength={5}
        maxLength={500}
        rows={3}
        className="rounded-lg border border-border bg-white px-3 py-2 text-sm font-normal"
      />
    </label>
  );
}

function Detalhe({
  l,
  mes,
  podeFechar,
  podeReabrir,
  acaoFechar,
  acaoReabrir,
}: { l: LinhaFechamento; mes: string } & Omit<TelaFechamentoProps, 'dados' | 'filtros' | 'meses'>) {
  const s = SITUACAO_FECHAMENTO[l.situacao];
  const totais = [
    {
      rotulo: 'Combustível no cartão (Prime)',
      valor: l.totalPrime,
      extra: `${l.abastecimentos} abastecimentos`,
    },
    { rotulo: 'Faturas das locadoras', valor: l.totalFaturas },
    { rotulo: 'Notas do financeiro local', valor: l.totalNotas },
  ];
  return (
    <Secao
      aria-live="polite"
      aria-label={`Fechamento de ${l.filial}`}
      className="flex flex-col gap-4 px-5 py-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-extrabold text-ink">
          {l.filial}
          <span className="block text-sm font-normal text-muted-foreground">
            {[l.nome, l.empresa].filter(Boolean).join(' · ')}
          </span>
        </h2>
        <StatusBadge tom={s.tom}>{s.rotulo}</StatusBadge>
      </div>
      <ul className="flex flex-col">
        {totais.map((t) => (
          <li
            key={t.rotulo}
            className="flex min-h-11 items-center justify-between gap-3 border-b border-border/60 text-sm"
          >
            <span>
              {t.rotulo}
              {t.extra && <span className="block text-xs text-muted-foreground">{t.extra}</span>}
            </span>
            <strong className="tabular-nums">{formatarMoeda(t.valor)}</strong>
          </li>
        ))}
        <li className="flex min-h-11 items-center justify-between gap-3 text-[15px] font-bold">
          <span>Total do mês</span>
          <span className="tabular-nums">{formatarMoeda(l.total)}</span>
        </li>
      </ul>

      <div className="flex flex-col gap-2">
        <h3 className="text-[15px] font-bold text-ink">Pendências</h3>
        {l.pendencias.length === 0 ? (
          <p className="text-sm text-sucesso">✓ Nada pendente.</p>
        ) : (
          <ul className="flex flex-col gap-1.5 text-sm">
            {l.pendencias.map((p, i) => (
              <li
                key={`${p.tipo}-${i}`}
                className="rounded-lg bg-atencao-suave px-3 py-2 text-foreground"
              >
                {p.descricao}
                {p.valor !== undefined && p.tipo !== 'prime_divergente' && (
                  <span className="text-muted-foreground">
                    {' '}
                    · previsto {formatarMoeda(p.valor)}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {fechado(l) && l.sha256 && (
        <div className="flex flex-col gap-1.5 border-t border-border pt-3 text-[13px]">
          <h3 className="text-[15px] font-bold text-ink">Pacote verificável</h3>
          <span className="flex items-center justify-between gap-2">
            SHA-256 dos totais e pendências
            <span title={`sha256:${l.sha256}`} className="font-mono font-bold tabular-nums">
              {hashCurto(l.sha256)}
            </span>
          </span>
          {l.assinadoEm && (
            <span className="text-muted-foreground">
              Fechado em {formatarDataHora(l.assinadoEm)}
            </span>
          )}
          <p
            role="status"
            className={cx(
              'rounded-lg px-3 py-2 font-semibold',
              l.hashConfere ? 'bg-sucesso-suave text-sucesso' : 'bg-critico-suave text-critico',
            )}
          >
            {l.hashConfere
              ? '✓ Confere: os totais gravados batem com o SHA-256 do fechamento.'
              : '✗ Não confere: os totais gravados foram alterados depois do fechamento.'}
          </p>
        </div>
      )}
      {l.reaberto && (
        <p className="rounded-lg bg-info-suave px-3 py-2 text-[13px] text-info">
          Reaberto para revisão. Os totais acima são os de agora.
        </p>
      )}

      {!fechado(l) && l.situacao !== 'coletando' && podeFechar && (
        <FormAcao
          acao={acaoFechar}
          botao={`Fechar ${rotuloMesLongo(mes)} de ${l.filial}`}
          rotulos={{ justificativa: 'Justificativa' }}
        >
          <input type="hidden" name="mes" value={mes} />
          <input type="hidden" name="filial_id" value={l.filialId} />
          {l.pendencias.length > 0 && (
            <Campo nome="justificativa" rotulo="Por que fechar com pendências?" />
          )}
        </FormAcao>
      )}
      {l.situacao === 'assinado' && podeReabrir && (
        <FormAcao acao={acaoReabrir} botao="Reabrir o mês" rotulos={{ motivo: 'Motivo' }}>
          <input type="hidden" name="mes" value={mes} />
          <input type="hidden" name="filial_id" value={l.filialId} />
          <Campo nome="motivo" rotulo="Por que reabrir?" />
        </FormAcao>
      )}
    </Secao>
  );
}

export function TelaFechamento(props: TelaFechamentoProps) {
  const { dados, filtros, meses } = props;
  const sel = filialSelecionada(dados.filiais, filtros.selecionada);
  const r = dados.resumo;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="text-[32px] font-extrabold text-ink">
          Fechamento de {rotuloMesLongo(dados.mes)}
        </h1>
        <p className="text-sm text-muted-foreground">
          {r.filiais} filiais · {r.pendencias} pendências · total do mês{' '}
          <strong className="text-foreground">{formatarMoeda(r.total)}</strong>
        </p>
      </div>
      <nav aria-label="Mês" className="flex gap-1 overflow-x-auto rounded-lg bg-white p-1">
        {meses.map((m) => (
          <Link
            key={m}
            href={href(filtros, m)}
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

      {dados.filiais.length === 0 ? (
        <EstadoVazio titulo="Nenhuma filial na sua área." />
      ) : (
        <>
          <ol aria-label="Situação das filiais" className="flex flex-wrap gap-2">
            {SITUACOES.map((s) => (
              <li key={s}>
                <StatusBadge tom={SITUACAO_FECHAMENTO[s].tom}>
                  {SITUACAO_FECHAMENTO[s].rotulo}: {r.porSituacao[s] ?? 0}
                </StatusBadge>
              </li>
            ))}
          </ol>
          <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
            <Secao aria-label="Filiais" className="overflow-x-auto px-5 py-4">
              <table className="w-full min-w-[640px] border-collapse text-sm">
                <caption className="sr-only">Fechamento por filial</caption>
                <thead>
                  <tr className="text-left text-muted-foreground">
                    <th className="border-b border-border px-1.5 py-2 font-semibold">Filial</th>
                    {['Prime', 'Faturas', 'Notas', 'Total'].map((c) => (
                      <th
                        key={c}
                        className="border-b border-border px-1.5 py-2 text-right font-semibold"
                      >
                        {c}
                      </th>
                    ))}
                    <th className="border-b border-border px-1.5 py-2 font-semibold">Situação</th>
                  </tr>
                </thead>
                <tbody>
                  {dados.filiais.map((x) => {
                    const on = x.filialId === sel?.filialId;
                    const s = SITUACAO_FECHAMENTO[x.situacao];
                    return (
                      <tr
                        key={x.filialId}
                        className={cx('border-b border-border/60', on && 'bg-primary/5')}
                      >
                        <td className="px-1.5">
                          <Link
                            href={href(filtros, dados.mes, x.filialId)}
                            aria-current={on ? 'true' : undefined}
                            scroll={false}
                            className="inline-flex min-h-11 items-center font-bold text-primary hover:underline"
                          >
                            {x.filial}
                          </Link>
                        </td>
                        {[x.totalPrime, x.totalFaturas, x.totalNotas].map((v, i) => (
                          <td key={i} className="px-1.5 text-right tabular-nums">
                            {formatarMoeda(v)}
                          </td>
                        ))}
                        <td className="px-1.5 text-right font-bold tabular-nums">
                          {formatarMoeda(x.total)}
                        </td>
                        <td className="px-1.5">
                          <StatusBadge tom={s.tom}>
                            {s.rotulo}
                            {x.pendencias.length > 0 && !fechado(x)
                              ? ` · ${x.pendencias.length}`
                              : ''}
                          </StatusBadge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Secao>
            {sel && (
              <Detalhe
                l={sel}
                mes={dados.mes}
                podeFechar={props.podeFechar}
                podeReabrir={props.podeReabrir}
                acaoFechar={props.acaoFechar}
                acaoReabrir={props.acaoReabrir}
              />
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            Faturas e notas vêm do orçamento importado (planilha de custo operacional). Lance o
            realizado que falta em Importação.{' '}
            <Link
              href="/importacao"
              className={cx(buttonVariants({ variant: 'link' }), 'h-auto p-0')}
            >
              Ir para Importação
            </Link>
          </p>
        </>
      )}
    </>
  );
}
