import { Secao, OrigemBadge, StatusBadge, cx, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { alternarProblema, lerProblemas, obterConclusao } from '@/lib/dados';
import { formatarKm } from '@/lib/formatar';

export const metadata: Metadata = { title: 'Concluir checklist' };

type Busca = {
  km?: string;
  dano?: string;
  feito?: string;
  marcadas?: string;
  refeitas?: string;
  problema?: string;
};

export default async function ConcluirPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const b = await searchParams;
  const c = await obterConclusao();
  const problemas = lerProblemas(b.problema);
  const comProblema = c.itens.filter((i) => problemas.includes(i.id)).map((i) => i.rotulo);
  const refeitas = Number(b.refeitas ?? 0);
  const url = (mais: Partial<Busca>) =>
    `/campo/checklist/concluir?${new URLSearchParams(Object.entries({ ...b, ...mais }).filter(([, v]) => v) as [string, string][])}`;

  if (b.feito) {
    return (
      <>
        <div className="flex flex-col items-center gap-2 py-4 text-center">
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-full bg-sucesso text-3xl text-white"
          >
            ✓
          </span>
          <h1 className="text-2xl font-bold text-ink">Checklist concluído</h1>
          <p className="text-muted-foreground">
            Abastecimento liberado no Prime. Pode seguir para o posto.
          </p>
        </div>
        <Secao className="p-4">
          <ol className="flex flex-col gap-2">
            {c.liberacao.map((l) => (
              <li key={l.etapa} className="flex items-center justify-between text-sm">
                <span>
                  <span aria-hidden="true" className="text-sucesso">
                    ✓{' '}
                  </span>
                  {l.etapa}
                </span>
                <span className="text-muted-foreground tabular-nums">{l.hora}</span>
              </li>
            ))}
          </ol>
        </Secao>
        <Secao className="p-4">
          <dl className="flex flex-col divide-y divide-border text-sm">
            {[
              ['Fotos', `5 · ${refeitas} ${refeitas === 1 ? 'refeita' : 'refeitas'} no celular`],
              [
                'Hodômetro',
                b.km === 'digitado'
                  ? `${formatarKm(c.km.digitado)} · gestão confere`
                  : `${formatarKm(c.km.foto)} · da foto`,
              ],
              ['Luz de injeção', `foto no chamado ${c.luzes.chamado}`],
              ['Itens com problema', comProblema.length ? comProblema.join(', ') : 'nenhum'],
              ['Dano informado', b.dano === 'sim' ? 'sim · vai para a gestão' : 'não'],
              ['Próximo checklist', c.proximoChecklist],
            ].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-2">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
        </Secao>{' '}
        <p className="text-center text-xs text-muted-foreground">
          Enviado às 07:44 · fotos com hash SHA-256 · registrado na auditoria
        </p>
        <Link href="/campo" className={cn(buttonVariants(), 'w-full')}>
          Voltar ao início
        </Link>
        <Link
          href="/campo/checklist"
          className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
        >
          Ver de novo (demonstração)
        </Link>
      </>
    );
  }

  const fontes = [
    { rotulo: 'Foto do painel', valor: c.km.foto, nota: 'lido pela IA' },
    {
      rotulo: 'Digitado por você',
      valor: c.km.digitado,
      nota: `diferença de ${c.km.foto - c.km.digitado} km`,
    },
    { rotulo: 'Último abastecimento', valor: c.km.prime, nota: 'Prime · 27/11' },
    { rotulo: 'Rastreador', valor: c.km.rastreador, nota: 'Mobi7 · hoje 06:00' },
  ];

  return (
    <>
      <h1 className="text-xl font-bold text-ink">Revisar e concluir · {c.placa}</h1>

      <Secao className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold text-ink">Km do painel</h2>
          <StatusBadge tom="ia">Sugestão IA · revisar</StatusBadge>
        </div>
        <ul className="flex flex-col divide-y divide-border text-sm">
          {fontes.map((f) => (
            <li key={f.rotulo} className="flex items-center justify-between py-2">
              <span>
                {f.rotulo}
                <span className="block text-xs text-muted-foreground">{f.nota}</span>
              </span>
              <span className="font-bold tabular-nums">{formatarKm(f.valor)}</span>
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Qual km vale">
          {(['foto', 'digitado'] as const).map((k) => (
            <Link
              key={k}
              href={url({ km: k })}
              scroll={false}
              aria-current={(b.km ?? 'foto') === k ? 'true' : undefined}
              className={cn(
                buttonVariants({ variant: (b.km ?? 'foto') === k ? 'default' : 'outline' }),
                'w-full',
              )}
            >
              {k === 'foto'
                ? `Usar ${c.km.foto.toLocaleString('pt-BR')} (foto)`
                : `Manter ${c.km.digitado.toLocaleString('pt-BR')}`}
            </Link>
          ))}
        </div>
        <p className="rounded-lg bg-atencao-suave p-2 text-sm text-atencao">
          <strong>Luz acesa: {c.luzes.acesa}</strong> · a foto vai para o chamado {c.luzes.chamado}.{' '}
          {c.luzes.apagadas}.
        </p>
      </Secao>

      <Secao className="flex flex-col gap-3 p-4">
        <h2 className="flex items-center gap-2 font-bold text-ink">
          <StatusBadge tom="ia">IA</StatusBadge> Mudou algo na lateral esquerda?
        </h2>
        <p className="text-sm text-muted-foreground">
          Perto da porta traseira, comparado com 21/11.
        </p>
        <div className="grid grid-cols-2 gap-2">
          {(['sim', 'nao'] as const).map((d) => (
            <Link
              key={d}
              href={url({ dano: d })}
              scroll={false}
              aria-current={b.dano === d ? 'true' : undefined}
              className={cn(
                buttonVariants({ variant: b.dano === d ? 'default' : 'outline' }),
                'w-full',
              )}
            >
              {d === 'sim' ? 'Sim, tem dano' : 'Não mudou nada'}
            </Link>
          ))}
        </div>
      </Secao>

      <Secao className="p-4">
        <h2 className="font-bold text-ink">Algum item com problema?</h2>
        <p className="mb-2 text-sm text-muted-foreground">
          Toque só no que tiver problema. O resto fica OK.
        </p>
        <ul className="grid grid-cols-2 gap-2">
          {c.itens.map((i) => {
            const ruim = problemas.includes(i.id);
            return (
              <li key={i.id}>
                <Link
                  href={url({ problema: alternarProblema(problemas, i.id) })}
                  scroll={false}
                  aria-pressed={ruim}
                  aria-label={`${i.rotulo}: ${ruim ? 'problema' : 'ok'}. Toque para mudar`}
                  className={cx(
                    'flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 text-sm',
                    ruim
                      ? 'border-critico bg-critico-suave font-bold text-critico'
                      : 'border-border bg-white font-semibold',
                  )}
                >
                  {i.rotulo}
                  <span className={cx('text-xs font-bold', ruim ? 'text-critico' : 'text-sucesso')}>
                    {ruim ? 'Problema' : 'OK'}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </Secao>
      <div className="flex flex-wrap gap-1.5">
        <OrigemBadge origem="prime" atualizado="27/11" />
        <OrigemBadge origem="mobi7" atualizado="hoje 06:00" />
      </div>

      <Link
        href={b.dano ? url({ feito: '1' }) : url({})}
        aria-disabled={!b.dano}
        className={cn(
          buttonVariants(),
          cx('min-h-14 w-full text-base', !b.dano && 'pointer-events-none opacity-50'),
        )}
      >
        Assinar e liberar abastecimento
      </Link>
      {!b.dano && (
        <p className="text-center text-xs text-muted-foreground">
          Responda a pergunta do dano para concluir.
        </p>
      )}
    </>
  );
}
