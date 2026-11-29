import { Secao, StatusBadge, cx, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { MODOS_PASSAGEM, etapasPassagem, obterPassagem } from '@/lib/dados';
import { formatarKm } from '@/lib/formatar';
import { lerPassagem, urlPassagem } from '@/lib/campo-passagem';

export const metadata: Metadata = { title: 'Peguei ou devolvi o veículo' };

export default async function PassagemPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const p = await obterPassagem();
  const e = lerPassagem(await searchParams, p);
  const etapas = etapasPassagem(e.modo);
  const idx = etapas.findIndex((x) => x.id === e.etapa);
  const recebe = p.candidatos.find((c) => c.id === e.quem)!;
  const url = (mais: Partial<typeof e>) => urlPassagem({ ...e, ...mais });
  const proxima = etapas[idx + 1]?.id ?? 'feito';
  const fotosFeitas = e.fotos;
  const faltamFotos = p.fotos.length - fotosFeitas;
  const assinantes =
    e.modo === 'passar' ? [p.comQuem.nome, recebe.nome] : [p.comQuem.nome.split(' ')[0]!];

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-ink">Veículo · {p.placa}</h1>
        <span className="text-sm font-semibold text-muted-foreground tabular-nums">
          {e.etapa === 'feito' ? 'feito' : `${idx + 1}/${etapas.length}`}
        </span>
      </div>

      <nav aria-label="O que você fez" className="grid grid-cols-3 gap-2">
        {(Object.keys(MODOS_PASSAGEM) as (keyof typeof MODOS_PASSAGEM)[]).map((m) => (
          <Link
            key={m}
            href={urlPassagem({ modo: m, etapa: etapasPassagem(m)[0]!.id, quem: e.quem, fotos: 0 })}
            aria-current={m === e.modo ? 'page' : undefined}
            className={cx(
              'flex min-h-14 flex-col items-center justify-center rounded-lg px-1 text-center text-xs font-semibold',
              m === e.modo
                ? 'border-2 border-primary bg-primary-suave text-ink'
                : 'border border-border bg-white text-muted-foreground',
            )}
          >
            {MODOS_PASSAGEM[m].rotulo}
          </Link>
        ))}
      </nav>

      <Secao className="flex items-center justify-between gap-3 p-4">
        <div className="flex flex-col">
          <strong className="text-ink">{p.placa}</strong>
          <span className="text-xs text-muted-foreground">{p.descricao}</span>
        </div>
        <div className="flex flex-col text-right text-xs">
          <span className="text-muted-foreground">
            {e.modo === 'peguei' ? 'Estava com' : 'Com'}
          </span>
          <strong>
            {p.comQuem.nome} · desde {p.comQuem.desde}
          </strong>
        </div>
      </Secao>

      {e.etapa !== 'feito' && (
        <nav aria-label="Etapas" className="flex gap-1">
          {etapas.map((x, i) => (
            <Link
              key={x.id}
              href={url({ etapa: x.id })}
              aria-current={x.id === e.etapa ? 'step' : undefined}
              className={cx(
                'flex min-h-11 flex-1 items-center justify-center rounded-lg text-xs',
                x.id === e.etapa
                  ? 'bg-ink font-bold text-white'
                  : i < idx
                    ? 'bg-sucesso-suave font-semibold text-sucesso'
                    : 'bg-background font-semibold text-muted-foreground',
              )}
            >
              {i + 1} · {x.rotulo}
            </Link>
          ))}
        </nav>
      )}

      {e.etapa === 'quem' && (
        <section className="flex flex-col gap-2" aria-labelledby="quem-titulo">
          <h2 id="quem-titulo" className="text-lg font-bold text-ink">
            Quem vai receber o veículo?
          </h2>
          {p.candidatos.map((c) =>
            c.podeReceber ? (
              <Link
                key={c.id}
                href={url({ quem: c.id })}
                scroll={false}
                aria-pressed={c.id === e.quem}
                className={cx(
                  'flex min-h-14 items-center justify-between gap-2 rounded-xl px-3 py-2',
                  c.id === e.quem
                    ? 'border-2 border-primary bg-primary-suave'
                    : 'border border-border bg-white',
                )}
              >
                <span className="flex flex-col">
                  <span className="font-semibold">{c.nome}</span>
                  <span className="text-xs text-muted-foreground">
                    CNH {c.cnh} · {c.validade}
                  </span>
                </span>
                <StatusBadge tom={c.tom}>{c.selo}</StatusBadge>
              </Link>
            ) : (
              <div
                key={c.id}
                aria-disabled="true"
                className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-border bg-background px-3 py-2 opacity-70"
              >
                <span className="flex flex-col">
                  <span className="font-semibold">{c.nome}</span>
                  <span className="text-xs text-muted-foreground">
                    CNH {c.cnh} · {c.validade}
                  </span>
                </span>
                <StatusBadge tom={c.tom}>{c.selo}</StatusBadge>
              </div>
            ),
          )}
          <p className="text-xs text-muted-foreground">
            Os dois ficam junto do veículo e usam este celular. CNH aparece mascarada; a validade
            vem do cadastro.
          </p>
        </section>
      )}

      {e.etapa === 'fotos' && (
        <section className="flex flex-col gap-3" aria-labelledby="fotos-titulo">
          <h2 id="fotos-titulo" className="text-lg font-bold text-ink">
            Fotos rápidas e km
          </h2>
          <div className="grid grid-cols-2 gap-2">
            {p.fotos.map((f, i) => {
              const feita = i < fotosFeitas;
              return (
                <Link
                  key={f}
                  href={url({ fotos: Math.max(fotosFeitas, i + 1) })}
                  scroll={false}
                  aria-pressed={feita}
                  className={cx(
                    'flex min-h-20 flex-col items-start justify-end gap-0.5 rounded-xl bg-white p-3 text-sm',
                    feita ? 'border border-sucesso' : 'border-2 border-dashed border-border',
                  )}
                >
                  <span className="font-semibold">{f}</span>
                  <span
                    className={cx('text-xs font-bold', feita ? 'text-sucesso' : 'text-primary')}
                  >
                    {feita ? '✓ feita' : 'Tirar foto'}
                  </span>
                </Link>
              );
            })}
          </div>
          <Secao className="flex flex-col gap-1 p-4 text-sm">
            <span className="text-muted-foreground">Hodômetro (km)</span>
            <strong className="text-lg">{formatarKm(p.km)}</strong>
            <span className="text-xs text-muted-foreground">
              {p.kmChecklist.quando}: {formatarKm(p.kmChecklist.valor)} · +
              {p.km - p.kmChecklist.valor} km no dia
            </span>
          </Secao>
          <div role="group" aria-label="Combustível no tanque" className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Combustível no tanque</span>
            <div className="grid grid-cols-4 gap-2">
              {p.combustivel.map((c) => (
                <Link
                  key={c}
                  href={url({ combustivel: c })}
                  scroll={false}
                  aria-pressed={c === e.combustivel}
                  className={cx(
                    'flex min-h-11 items-center justify-center rounded-lg text-sm',
                    c === e.combustivel
                      ? 'border-2 border-primary bg-primary-suave font-bold'
                      : 'border border-border bg-white font-semibold',
                  )}
                >
                  {c}
                </Link>
              ))}
            </div>
          </div>
          <div role="group" aria-label="Dano novo" className="flex flex-col gap-1">
            <span className="text-sm font-semibold">
              {e.modo === 'passar' ? 'Os dois viram algum dano novo?' : 'Viu algum dano novo?'}
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(['sim', 'nao'] as const).map((d) => (
                <Link
                  key={d}
                  href={url({ dano: d })}
                  scroll={false}
                  aria-pressed={d === e.dano}
                  className={cn(
                    buttonVariants({ variant: d === e.dano ? 'default' : 'outline' }),
                    'w-full',
                  )}
                >
                  {d === 'sim' ? 'Sim, registrar' : 'Não'}
                </Link>
              ))}
            </div>
            {e.dano === 'sim' && (
              <p className="rounded-lg bg-atencao-suave p-2 text-xs text-atencao">
                {e.modo === 'peguei'
                  ? `O dano fica no período de ${p.comQuem.nome}, antes de você pegar.`
                  : `O dano fica no período de ${p.comQuem.nome} (desde ${p.comQuem.desde}).`}
              </p>
            )}
          </div>
        </section>
      )}

      {e.etapa === 'assinaturas' && (
        <section className="flex flex-col gap-3" aria-labelledby="ass-titulo">
          <h2 id="ass-titulo" className="text-lg font-bold text-ink">
            {e.modo === 'passar' ? 'Os dois confirmam' : 'Confirme'}
          </h2>
          <Secao className="flex flex-col divide-y divide-border p-4 text-sm">
            {[
              ['Fotos', `${fotosFeitas} de ${p.fotos.length}`],
              ['Hodômetro · combustível', `${formatarKm(p.km)} · ${e.combustivel}`],
              ['Dano novo', e.dano === 'sim' ? 'sim · período anterior' : 'não'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2 py-1.5">
                <span className="text-muted-foreground">{k}</span>
                <strong>{v}</strong>
              </div>
            ))}
          </Secao>
          {assinantes.map((nome, i) => {
            const assinado = e.assinou > i;
            return (
              <div key={nome} className="flex flex-col gap-1">
                <span className="text-sm font-semibold">
                  {e.modo === 'passar' ? (i === 0 ? 'Entrega' : 'Recebe') : 'Você'} · {nome}
                </span>
                {assinado ? (
                  <div className="flex h-20 items-end rounded-lg border border-sucesso bg-sucesso-suave p-2 text-xs font-bold text-sucesso">
                    ✓ assinado
                  </div>
                ) : (
                  <Link
                    href={url({ assinou: i + 1 })}
                    scroll={false}
                    className="flex h-20 items-center justify-center rounded-lg border-2 border-dashed border-border bg-background text-sm font-semibold text-primary"
                  >
                    Toque para assinar como {nome.split(' ')[0]}
                  </Link>
                )}
              </div>
            );
          })}
        </section>
      )}

      {e.etapa === 'feito' ? (
        <section className="flex flex-col gap-3" role="status">
          <div className="flex flex-col items-center gap-2 py-2 text-center">
            <span
              aria-hidden="true"
              className="flex size-14 items-center justify-center rounded-full bg-sucesso text-2xl text-white"
            >
              ✓
            </span>
            <h2 className="text-xl font-bold text-ink">
              {e.modo === 'peguei'
                ? 'Você está com o veículo'
                : e.modo === 'devolvi'
                  ? 'Devolução registrada'
                  : 'Passagem registrada'}
            </h2>
            <p className="text-sm text-muted-foreground">
              {e.modo === 'peguei'
                ? `Seu período de uso do ${p.placa} começou agora.`
                : e.modo === 'devolvi'
                  ? `Seu período de uso do ${p.placa} foi encerrado.`
                  : `${recebe.nome} está com o ${p.placa} desde agora.`}
            </p>
          </div>
          <Secao className="flex flex-col gap-2 p-4 text-sm">
            <span className="font-semibold text-muted-foreground">Períodos de posse</span>
            <div className="flex items-center justify-between">
              <span>
                <strong>{p.comQuem.nome}</strong>
                <span className="block text-xs text-muted-foreground">
                  {p.comQuem.desde} → agora
                </span>
              </span>
              <StatusBadge tom="neutro">encerrado</StatusBadge>
            </div>
            {e.modo !== 'devolvi' && (
              <div className="flex items-center justify-between">
                <span>
                  <strong>{e.modo === 'passar' ? recebe.nome : 'Você'}</strong>
                  <span className="block text-xs text-muted-foreground">agora → em aberto</span>
                </span>
                <StatusBadge tom="sucesso">aberto</StatusBadge>
              </div>
            )}
          </Secao>
          <p className="text-xs text-muted-foreground">
            Danos e multas passam a ser sugeridos pelo período de posse. Termo em PDF · SHA-256{' '}
            {p.termoHash}.
          </p>
          <Link href="/campo" className={cn(buttonVariants(), 'w-full')}>
            Voltar ao início
          </Link>
          <Link
            href={urlPassagem({ modo: e.modo, etapa: etapas[0]!.id, quem: e.quem, fotos: 0 })}
            className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
          >
            Ver de novo (demonstração)
          </Link>
        </section>
      ) : e.etapa === 'fotos' && faltamFotos > 0 ? (
        <span
          aria-disabled="true"
          className={cn(buttonVariants(), 'pointer-events-none min-h-14 w-full opacity-50')}
        >
          {faltamFotos === 1 ? 'Falta 1 foto' : `Faltam ${faltamFotos} fotos`}
        </span>
      ) : e.etapa === 'assinaturas' && e.assinou < assinantes.length ? (
        <span
          aria-disabled="true"
          className={cn(buttonVariants(), 'pointer-events-none min-h-14 w-full opacity-50')}
        >
          {assinantes.length - e.assinou === 1 ? 'Falta 1 assinatura' : 'Faltam as assinaturas'}
        </span>
      ) : (
        <Link
          href={url({ etapa: proxima })}
          className={cn(buttonVariants(), 'min-h-14 w-full text-base')}
        >
          {proxima === 'feito' ? 'Concluir' : 'Continuar'}
        </Link>
      )}
    </>
  );
}
