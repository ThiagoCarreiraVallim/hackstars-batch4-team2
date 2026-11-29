import { can } from '@frota/auth';
import {
  AvisoSimulado,
  Secao,
  SecaoCabecalho,
  DataTable,
  EstadoVazio,
  OrigemBadge,
  KpiCard,
  StatusBadge,
  AbasNav,
  Timeline,
  cx,
  type LinkComponent,
  buttonVariants,
  cn,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  CONTRATO_ROTULOS,
  SITUACAO_ROTULOS,
  USO_ROTULOS,
  VINCULO_ROTULOS,
  obterFicha360,
  tomTransacao,
  type ServicoManutencao,
  type TransacaoPrime,
} from '@/lib/dados';
import {
  formatarAno,
  formatarDataHora,
  formatarKm,
  formatarKmPorLitro,
  formatarMoeda,
  formatarNumero,
  formatarPlaca,
} from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return { title: `Ficha 360° · ${formatarPlaca(id.toUpperCase())}` };
}

type Busca = { aba?: string; posse?: string; regra?: string; dano?: string };

export default async function FichaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Busca>;
}) {
  const { sessao, permitido } = await exigirEscopo('veiculos:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê a ficha do veículo." />;

  const [{ id }, busca] = await Promise.all([params, searchParams]);
  const ficha = await obterFicha360(decodeURIComponent(id), {
    verDadosPessoais: can(sessao, 'dados_pessoais:ler'),
  });
  if (!ficha) notFound();

  const aba = busca.aba ?? 'linha';
  const posse = busca.posse ?? (ficha.periodos.length ? 'joao' : 'todos');
  const regra = ficha.regras.find((r) => r.id === busca.regra) ?? ficha.regras[0];
  const url = (mais: Partial<Busca>) => {
    const q = new URLSearchParams(
      Object.entries({ aba, posse, regra: regra?.id, ...mais }).filter(([, v]) => v) as [
        string,
        string,
      ][],
    );
    return `/veiculos/${ficha.placa}?${q}`;
  };
  const nomes = Object.fromEntries(ficha.periodos.map((p) => [p.id, p.nome]));
  const eventos = ficha.eventos.filter(
    (e) => posse === 'todos' || e.posse === posse || e.posse === 'todos',
  );
  const situacao = SITUACAO_ROTULOS[ficha.situacao];
  const ind = ficha.indicadores;

  return (
    <>
      <nav aria-label="Trilha" className="text-sm text-muted-foreground">
        <Link href="/veiculos" className="hover:underline">
          Veículos
        </Link>{' '}
        › {formatarPlaca(ficha.placa)}
      </nav>

      <Secao className="flex flex-wrap items-start gap-6">
        <div
          aria-hidden="true"
          className="flex h-28 w-40 flex-col items-center justify-center rounded-xl bg-background text-center text-xs text-muted-foreground"
        >
          Foto do
          <br />
          checklist 28/11
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-ink">
              {formatarPlaca(ficha.placa)}
            </h1>
            <StatusBadge tom={situacao.tom}>{situacao.rotulo}</StatusBadge>
            {ficha.destaque && <StatusBadge tom="atencao">{ficha.destaque}</StatusBadge>}
            <AvisoSimulado />
          </div>
          <p className="text-muted-foreground">
            {ficha.marca} {ficha.modelo} · {formatarAno(ficha.ano)} · {formatarKm(ficha.kmAtual)}
          </p>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-4">
            <div>
              <dt className="text-muted-foreground">Filial</dt>
              <dd className="font-semibold">
                {ficha.filial}
                <span className="block text-xs font-normal text-muted-foreground">
                  {ficha.empresaNome}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Depto</dt>
              <dd className="font-semibold">{ficha.departamentoNome}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Contrato</dt>
              <dd className="font-semibold">
                {CONTRATO_ROTULOS[ficha.contrato]}
                {ficha.contratoFim &&
                  ` · até ${ficha.contratoFim.toLocaleDateString('pt-BR', { month: '2-digit', year: 'numeric' })}`}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Com</dt>
              <dd className="font-semibold">
                {ficha.condutor && ficha.condutorId ? (
                  <Link
                    href={`/pessoas/${ficha.condutorId}`}
                    className="text-primary hover:underline"
                  >
                    {ficha.condutor}
                  </Link>
                ) : (
                  (ficha.condutor ?? USO_ROTULOS.coletivo)
                )}
                {ficha.condutorDocumento && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {ficha.posseDesde && `desde ${ficha.posseDesde} · `}CNH{' '}
                    {ficha.condutorDocumento.cnh} · CPF {ficha.condutorDocumento.cpf}
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" className={buttonVariants()}>
            Cobrar checklist
          </button>
          <button type="button" className={buttonVariants({ variant: 'outline' })}>
            Gerar dossiê de devolução
          </button>
          <a
            href={`/veiculos/${encodeURIComponent(ficha.placa)}/crlv`}
            className={buttonVariants({ variant: 'outline' })}
          >
            Baixar CRLV
          </a>
        </div>
      </Secao>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Secao className="flex flex-col gap-4">
          <AbasNav
            rotulo="Seções da ficha"
            ativo={aba}
            Link={Link as LinkComponent}
            itens={[
              { id: 'linha', rotulo: 'Linha do tempo e posse', href: url({ aba: 'linha' }) },
              { id: 'danos', rotulo: 'Checklists e danos', href: url({ aba: 'danos' }) },
              { id: 'manutencao', rotulo: 'Manutenção e pneus', href: url({ aba: 'manutencao' }) },
              {
                id: 'abastecimentos',
                rotulo: 'Abastecimentos (Prime)',
                href: url({ aba: 'abastecimentos' }),
              },
            ]}
          />

          {aba === 'linha' && (
            <>
              {ficha.periodos.length > 0 && (
                <section aria-labelledby="posse-titulo" className="flex flex-col gap-2">
                  <h2 id="posse-titulo" className="font-bold text-ink">
                    Períodos de posse
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Quem estava com o veículo quando cada coisa aconteceu · clique para filtrar
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {ficha.periodos.map((p) => (
                      <Link
                        key={p.id}
                        href={url({ posse: p.id })}
                        scroll={false}
                        aria-current={p.id === posse ? 'true' : undefined}
                        className={cx(
                          'flex min-h-14 flex-1 flex-col justify-center rounded-lg px-3.5 py-1.5',
                          p.id === posse
                            ? 'bg-primary text-white'
                            : 'border border-border bg-background text-foreground',
                        )}
                      >
                        <span className="font-semibold">{p.nome}</span>
                        <span
                          className={cx(
                            'text-xs font-semibold',
                            p.id === posse ? 'text-white/85' : 'text-muted-foreground',
                          )}
                        >
                          {p.intervalo}
                        </span>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
              <Timeline
                rotulo="Eventos do veículo"
                itens={eventos.map((e) => ({
                  id: e.id,
                  quando: e.quando,
                  titulo: e.titulo,
                  tipo: e.tipo,
                  detalhe: e.detalhe,
                  tom: e.tom,
                  rodape: (
                    <>
                      <OrigemBadge origem={e.origem} atualizado={e.origemTexto} />
                      {nomes[e.posse] && (
                        <span className="font-semibold text-muted-foreground">
                          posse: {nomes[e.posse]}
                        </span>
                      )}
                    </>
                  ),
                }))}
              />
            </>
          )}

          {aba === 'danos' &&
            (ficha.sugestaoDano ? (
              <section aria-labelledby="dano-titulo" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="dano-titulo" className="font-bold text-ink">
                    {ficha.sugestaoDano.local} · comparação entre checklists
                  </h2>
                  {busca.dano === 'confirmado' ? (
                    <StatusBadge tom="sucesso">Dano confirmado pela gestão</StatusBadge>
                  ) : busca.dano === 'descartado' ? (
                    <StatusBadge tom="neutro">Sugestão descartada</StatusBadge>
                  ) : (
                    <StatusBadge tom="ia">Sugestão IA · aguardando revisão</StatusBadge>
                  )}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {[
                    ['Foto · checklist 21/11', ficha.sugestaoDano.antes],
                    ['Foto · checklist 28/11 · área marcada', ficha.sugestaoDano.depois],
                  ].map(([t, meta], i) => (
                    <figure key={t} className="flex flex-col gap-1">
                      <div
                        aria-hidden="true"
                        className={cx(
                          'relative h-40 rounded-xl bg-background',
                          i === 1 && 'outline-2 outline-dashed outline-ia -outline-offset-8',
                        )}
                      />
                      <figcaption className="text-sm">
                        <span className="font-semibold">{t}</span>
                        <br />
                        <span className="text-xs text-muted-foreground">{meta}</span>
                      </figcaption>
                    </figure>
                  ))}
                </div>
                <p className="text-sm">{ficha.sugestaoDano.explicacao}</p>
                {!busca.dano && (
                  <div className="flex flex-wrap gap-2">
                    <Link
                      href={url({ dano: 'confirmado' })}
                      scroll={false}
                      className={buttonVariants()}
                    >
                      Confirmar dano
                    </Link>
                    <Link
                      href={url({ dano: 'descartado' })}
                      scroll={false}
                      className={buttonVariants({ variant: 'outline' })}
                    >
                      Descartar sugestão
                    </Link>
                  </div>
                )}
                <p className="text-xs text-muted-foreground">
                  R10: a sugestão só vale depois que uma pessoa autorizada confirma.
                </p>
              </section>
            ) : (
              <EstadoVazio
                titulo="Nenhum dano novo"
                descricao="Os últimos checklists não mostram mudança na lataria."
              />
            ))}

          {aba === 'abastecimentos' && (
            <>
              <p className="text-sm text-muted-foreground">
                Transações do cartão no Prime: aprovadas e bloqueadas, com o motivo como o Prime
                informa. Bloqueada não entra no consumo nem nos totais.
              </p>
              <DataTable<TransacaoPrime>
                legenda="Abastecimentos do veículo no Prime"
                linhas={ficha.abastecimentos}
                chaveLinha={(t) => t.id}
                vazio="Nenhuma transação no Prime neste período."
                colunas={[
                  {
                    chave: 'quando',
                    titulo: 'Quando',
                    render: (t) => formatarDataHora(t.ocorridoEm),
                  },
                  {
                    chave: 'posto',
                    titulo: 'Posto',
                    render: (t) => (
                      <span className="flex flex-col">
                        <span>{t.posto}</span>
                        <span className="text-xs text-muted-foreground">{t.cidade}</span>
                      </span>
                    ),
                  },
                  { chave: 'produto', titulo: 'Produto', render: (t) => t.produto },
                  {
                    chave: 'litros',
                    titulo: 'Litros',
                    alinhar: 'direita',
                    render: (t) => `${t.litros.toLocaleString('pt-BR')} L`,
                  },
                  {
                    chave: 'valor',
                    titulo: 'Valor',
                    alinhar: 'direita',
                    render: (t) => (
                      <span className="flex flex-col items-end">
                        <span>{formatarMoeda(t.valor)}</span>
                        <span className="text-xs text-muted-foreground">
                          {formatarMoeda(t.precoLitro)}/L
                        </span>
                      </span>
                    ),
                  },
                  {
                    chave: 'km',
                    titulo: 'Km',
                    alinhar: 'direita',
                    render: (t) => formatarKm(t.km),
                  },
                  {
                    chave: 'status',
                    titulo: 'Situação',
                    render: (t) => (
                      <span className="flex flex-col gap-0.5">
                        <StatusBadge tom={tomTransacao(t).tom}>
                          {tomTransacao(t).rotulo}
                        </StatusBadge>
                        {t.motivo && <span className="text-xs">{t.motivo}</span>}
                        {t.mensagemPrime && (
                          <span className="text-xs text-muted-foreground">
                            Prime: &ldquo;{t.mensagemPrime}&rdquo;
                          </span>
                        )}
                      </span>
                    ),
                  },
                ]}
              />
              <OrigemBadge origem="prime" atualizado="dados simulados no formato do export" />
            </>
          )}

          {aba === 'manutencao' && (
            <>
              <div className="grid gap-3 md:grid-cols-3">
                <KpiCard
                  rotulo="Próxima revisão"
                  valor={formatarKm(ind.proximaRevisao.km)}
                  destaque={`faltam ${formatarKm(ind.proximaRevisao.faltam)} · paga pela ${ind.proximaRevisao.quemPaga}`}
                />
                <KpiCard
                  rotulo="Franquia de pneus"
                  valor={
                    ind.pneus
                      ? `${ind.pneus.restantes} de ${ind.pneus.total} restantes`
                      : 'sem franquia'
                  }
                  destaque={ind.pneus?.prazo}
                  tom="atencao"
                />
                <KpiCard
                  rotulo="Gasto em 12 meses"
                  valor={formatarMoeda(ind.gasto12m.valor)}
                  destaque={`${ind.gasto12m.servicos} serviços · ${ind.gasto12m.prestadores} prestadores`}
                />
              </div>
              <DataTable<ServicoManutencao>
                legenda="Serviços de manutenção"
                legendaVisivel
                linhas={ficha.manutencoes}
                chaveLinha={(m) => m.data + m.servico}
                vazio="Nenhum serviço registrado nos últimos 12 meses."
                colunas={[
                  { chave: 'data', titulo: 'Data', render: (m) => m.data },
                  { chave: 'servico', titulo: 'Serviço', render: (m) => m.servico },
                  { chave: 'prestador', titulo: 'Prestador', render: (m) => m.prestador },
                  { chave: 'quem', titulo: 'Quem pagou', render: (m) => m.quemPagou },
                  {
                    chave: 'valor',
                    titulo: 'Valor',
                    alinhar: 'direita',
                    render: (m) => formatarMoeda(m.valor),
                  },
                ]}
              />
            </>
          )}
        </Secao>

        <div className="flex flex-col gap-6">
          {regra ? (
            <Secao>
              <SecaoCabecalho
                titulo="Regras do contrato"
                descricao={`${CONTRATO_ROTULOS[ficha.contrato]} · quem autoriza, quem paga e onde consertar em cada caso.`}
              />
              <nav aria-label="Casos do contrato" className="mb-3 flex flex-wrap gap-1.5">
                {ficha.regras.map((r) => (
                  <Link
                    key={r.id}
                    href={url({ regra: r.id })}
                    scroll={false}
                    aria-current={r.id === regra.id ? 'true' : undefined}
                    className={cx(
                      'inline-flex min-h-11 items-center rounded-full border px-3 text-sm font-semibold',
                      r.id === regra.id
                        ? 'border-primary bg-primary text-white'
                        : 'border-border text-muted-foreground',
                    )}
                  >
                    {r.rotulo}
                  </Link>
                ))}
              </nav>
              <dl className="flex flex-col gap-2 text-sm">
                {regra.linhas.map((l) => (
                  <div key={l.chave} className="grid grid-cols-[120px_1fr] gap-2">
                    <dt className="text-muted-foreground">{l.chave}</dt>
                    <dd className="font-semibold">{l.valor}</dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 rounded-lg bg-primary-suave p-3 text-sm">
                <span className="font-semibold">Neste veículo:</span> {regra.nesteVeiculo}
              </div>
              <button
                type="button"
                className={cn(buttonVariants({ variant: 'outline' }), 'mt-3 w-full')}
              >
                {regra.acao}
              </button>
              <p className="mt-3 text-xs text-muted-foreground">
                <OrigemBadge origem="manual" /> resumo das cláusulas; regras simuladas para o
                protótipo, revisar com o contrato.
              </p>
            </Secao>
          ) : (
            <Secao>
              <SecaoCabecalho
                titulo="Regras do contrato"
                descricao={
                  ficha.contrato === 'proprio'
                    ? `Veículo próprio: manutenção pela política interna da ${ficha.empresaNome}.`
                    : `${CONTRATO_ROTULOS[ficha.contrato]}: regras do contrato ainda não cadastradas.`
                }
              />
            </Secao>
          )}

          <Secao>
            <SecaoCabecalho titulo="Cadastro no Prime" nivel={2} />
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
              <div>
                <dt className="text-muted-foreground">Unidade</dt>
                <dd className="font-semibold">{ficha.prime.unidade}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Subunidade</dt>
                <dd className="font-semibold">{ficha.prime.subunidade}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Vínculo</dt>
                <dd className="font-semibold">
                  {ficha.prime.vinculo ? VINCULO_ROTULOS[ficha.prime.vinculo] : 'não informado'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Cartão</dt>
                <dd className="font-semibold tabular-nums">final {ficha.prime.cartaoFinal}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Saldo do ciclo</dt>
                <dd className="font-semibold">
                  {ficha.prime.saldoContratado
                    ? `${formatarMoeda(ficha.prime.saldoRestante ?? 0)} de ${formatarMoeda(ficha.prime.saldoContratado)}`
                    : 'sem limite de saldo'}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Código no Prime</dt>
                <dd className="font-semibold tabular-nums">{ficha.prime.codigo}</dd>
              </div>
            </dl>
            <div className="mt-3">
              <OrigemBadge origem="prime" atualizado="há 12 min" />
            </div>
          </Secao>

          <Secao>
            <SecaoCabecalho titulo="Uso no mês" nivel={2} />
            <dl className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <dt className="text-muted-foreground">Consumo</dt>
                <dd className="text-xl font-bold text-ink">
                  {formatarKmPorLitro(ind.usoMes.kmPorLitro)}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Custo/km</dt>
                <dd className="text-xl font-bold text-ink">{formatarMoeda(ind.usoMes.custoKm)}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Rodado</dt>
                <dd className="text-xl font-bold text-ink">
                  {formatarNumero(ind.usoMes.rodado)} km
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Em OS</dt>
                <dd className="text-xl font-bold text-ink">{formatarNumero(ind.usoMes.emOs)} km</dd>
              </div>
            </dl>
            {ind.usoMes.rodado > ind.usoMes.emOs && (
              <Link
                href="/conciliacao"
                className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline"
              >
                {formatarNumero(ind.usoMes.rodado - ind.usoMes.emOs)} km sem OS · ver conciliação →
              </Link>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5">
              <OrigemBadge origem="prime" atualizado="há 12 min" />
              <OrigemBadge origem="mobi7" atualizado="hoje 06:00" />
              <OrigemBadge origem="ia" atualizado="km lido da foto · revisado" />
            </div>
          </Secao>
        </div>
      </div>
    </>
  );
}
