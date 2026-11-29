import { AbasNav, EstadoVazio, cn, type LinkComponent } from '@frota/ui';
import { hrefCom } from '@/lib/painel/filtros';
import { cadeia } from '@/lib/painel/kpis';
import { ABAS_PAINEL, type AbaPainel, type SecaoPainel } from '@/lib/painel/secoes';
import { hrefDetalhe, type ContextoPainel } from '@/lib/painel/visoes';
import { CadeiaGastos } from './indicadores-kpi';

/** Conteúdo do /painel: cadeia, qnav, abas e as seções registradas da aba ativa. */
export function PainelConteudo({
  ctx,
  aba,
  secoes,
  Link,
}: {
  ctx: ContextoPainel;
  aba: AbaPainel;
  /** Seções visíveis ao perfil, na ordem do perfil. */
  secoes: SecaoPainel[];
  Link: LinkComponent;
}) {
  const daAba = secoes.filter((s) => s.aba === aba);
  const qnav = secoes.filter((s) => s.qnav !== false);
  const vazio = ctx.dados.gastos.linhas.length === 0 && ctx.dados.bloqueios.linhas.length === 0;
  return (
    <>
      <CadeiaGastos elos={cadeia(ctx.dados)} href={(i) => hrefDetalhe(i, ctx.busca)} Link={Link} />
      <nav aria-label="Seções do painel" className="flex flex-wrap gap-1.5">
        {qnav.map((s) => (
          <Link
            key={s.id}
            href={`${hrefCom('/painel', ctx.busca, { aba: s.aba === 'resumo' ? undefined : s.aba })}#${s.id}`}
            className="inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-medium hover:border-primary sm:min-h-9"
          >
            {s.rotulo}
          </Link>
        ))}
      </nav>
      <AbasNav
        rotulo="Abas do painel"
        ativo={aba}
        Link={Link}
        itens={ABAS_PAINEL.map((a) => ({
          id: a.id,
          rotulo: a.rotulo,
          href:
            a.href ?? hrefCom('/painel', ctx.busca, { aba: a.id === 'resumo' ? undefined : a.id }),
        }))}
      />
      {vazio && aba !== 'economia' ? (
        <EstadoVazio
          titulo="Sem gastos no período escolhido."
          descricao="Escolha outro período ou tire algum filtro."
        />
      ) : daAba.length === 0 ? (
        <EstadoVazio
          titulo="Em breve"
          descricao="Esta aba ainda não tem conteúdo. Ela entra numa próxima entrega."
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          {daAba.map((s) => (
            <section
              key={s.id}
              id={s.id}
              aria-label={s.rotulo}
              className={cn('scroll-mt-20', s.largo && 'xl:col-span-2')}
            >
              <s.Componente ctx={ctx} Link={Link} ancora={s.id} />
            </section>
          ))}
        </div>
      )}
    </>
  );
}
