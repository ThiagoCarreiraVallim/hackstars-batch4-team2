// Nota da Frota (0 a 100) no painel da diretoria: cartão com a filial escolhida e os 4
// componentes (pesos 30/30/20/20, faixas 85/65), e o ranking das filiais. Server Component; a
// escolha da filial é por URL.
import { Secao, LinkPadrao, StatusBadge, cx, type LinkComponent } from '@frota/ui';
import { COMPONENTES_NOTA, faixaNota, type NotaFilial, type NotaFrota } from '@/lib/dados';

const variacaoTexto = (v: number) => (v > 0 ? `↑ ${v}` : v < 0 ? `↓ ${-v}` : '=');

export function NotaFrotaCard({ nota, filial }: { nota: NotaFrota; filial: NotaFilial }) {
  const faixa = faixaNota(filial.nota);
  return (
    <Secao aria-labelledby="nota-frota-titulo" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="nota-frota-titulo" className="text-lg font-bold text-ink">
            Nota da Frota · {filial.filial}
          </h2>
          <span className="text-sm text-muted-foreground">
            {filial.empresaNome} · {filial.posicao}º de {nota.ranking.length} · {nota.periodo} ·
            média do grupo {nota.mediaGrupo}
          </span>
        </div>
        <span className="flex items-baseline gap-2">
          <strong className="text-5xl font-extrabold text-ink tabular-nums">{filial.nota}</strong>
          <span className="text-sm text-muted-foreground">/ 100</span>
        </span>
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <StatusBadge tom={faixa.tom}>{faixa.rotulo}</StatusBadge>
        <span className="text-muted-foreground">
          {variacaoTexto(filial.variacao)} vs. mês anterior
        </span>
      </p>
      <ul className="flex flex-col gap-3">
        {filial.componentes.map((c) => {
          const peso = COMPONENTES_NOTA.find((x) => x.id === c.id)?.peso ?? 0;
          return (
            <li key={c.id} className="flex flex-col gap-1">
              <span className="flex justify-between gap-2 text-sm">
                <span className="font-semibold text-ink">
                  {c.rotulo}{' '}
                  <span className="font-normal text-muted-foreground">
                    · peso {Math.round(peso * 100)}%
                  </span>
                </span>
                <strong className="tabular-nums">{c.pontos}</strong>
              </span>
              <span aria-hidden="true" className="h-2 rounded-full bg-background">
                <span
                  className={cx(
                    'block h-2 rounded-full',
                    faixaNota(c.pontos).tom === 'critico' ? 'bg-critico' : 'bg-primary',
                  )}
                  style={{ width: `${c.pontos}%` }}
                />
              </span>
              <span className="text-xs text-muted-foreground">{c.detalhe}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        Calculada com dados que o sistema já coleta: checklists semanais, prazo e responsável dos
        chamados e cadastro das pessoas da própria filial.
        {nota.simulado ? ' Valores simulados.' : ''}
      </p>
    </Secao>
  );
}

export function RankingNotaFrota({
  nota,
  selecionada,
  href,
  Link = LinkPadrao,
}: {
  nota: NotaFrota;
  selecionada: string;
  href: (filial: string) => string;
  Link?: LinkComponent;
}) {
  return (
    <Secao aria-labelledby="ranking-titulo" className="flex flex-col gap-3 px-5">
      <h2 id="ranking-titulo" className="text-lg font-bold text-ink">
        Ranking das filiais
      </h2>
      <ol className="flex flex-col">
        {nota.ranking.map((f) => {
          const on = f.filial === selecionada;
          const faixa = faixaNota(f.nota);
          return (
            <li
              key={f.filial}
              className={cx('border-b border-border/60 last:border-b-0', on && 'bg-primary/5')}
            >
              <Link
                href={href(f.filial)}
                aria-current={on ? 'page' : undefined}
                className="grid min-h-11 grid-cols-[2rem_minmax(0,1fr)_3rem_5.5rem_3rem] items-center gap-2 px-2 text-sm"
              >
                <span className="text-muted-foreground tabular-nums">{f.posicao}º</span>
                <span className="truncate font-semibold text-ink">
                  {f.filial}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {f.empresaNome}
                  </span>
                </span>
                <strong className="text-right text-base tabular-nums">{f.nota}</strong>
                <StatusBadge tom={faixa.tom}>{faixa.rotulo}</StatusBadge>
                <span className="text-right text-xs text-muted-foreground tabular-nums">
                  {variacaoTexto(f.variacao)}
                </span>
              </Link>
            </li>
          );
        })}
      </ol>
    </Secao>
  );
}
