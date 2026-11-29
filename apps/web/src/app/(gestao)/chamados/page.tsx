import { can } from '@frota/auth';
import { MANUTENCAO_TIPOS } from '@frota/domain';
import {
  AvisoSimulado,
  Secao,
  SecaoCabecalho,
  DataTable,
  EstadoVazio,
  PaginaCabecalho,
  SelectField,
  KpiCard,
  StatusBadge,
  TextAreaField,
  TextField,
  cx,
  buttonVariants,
} from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { FormAcao } from '@/components/form-acao';
import { acaoCadastrarOs } from '@/lib/acoes-gestao';
import {
  COLUNAS_CHAMADO,
  GRUPOS_CHAMADO,
  PRIORIDADE_CHAMADO,
  TIPO_OS_ROTULOS,
  listarChamados,
  listarOrdensServico,
  obterResumoChamados,
  type OrdemServico,
} from '@/lib/dados';
import { formatarData, formatarDataHora, formatarMoeda, formatarPlaca } from '@/lib/formatar';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Chamados e ordens de serviço' };
export const dynamic = 'force-dynamic';

const CANAIS = { whatsapp: 'WhatsApp', formulario: 'App', web: 'Web' } as const;

const ROTULOS_OS = {
  placa: 'Placa',
  tipo: 'Tipo',
  descricao: 'Serviço',
  prestador: 'Prestador',
  custo: 'Valor',
  km: 'Hodômetro',
  data: 'Data',
  chamado: 'Chamado',
};

export default async function ChamadosPage({
  searchParams,
}: {
  searchParams: Promise<{ grupo?: string; sel?: string }>;
}) {
  const { sessao, permitido } = await exigirEscopo('chamados:gerir');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não atende chamados." />;
  const { grupo: g, sel } = await searchParams;
  const grupo = GRUPOS_CHAMADO.find((x) => x === g);
  const [chamados, todos, resumo, ordens] = await Promise.all([
    listarChamados({ grupo }),
    listarChamados(),
    obterResumoChamados(),
    listarOrdensServico(),
  ]);
  const atual = todos.find((c) => String(c.numero) === sel) ?? todos[0]!;
  const podeOs = can(sessao, 'manutencoes:editar');
  const url = (mais: { grupo?: string; sel?: string }) => {
    const q = new URLSearchParams(
      Object.entries({ grupo, sel: String(atual.numero), ...mais }).filter(([, v]) => v) as [
        string,
        string,
      ][],
    );
    return `/chamados?${q}`;
  };

  return (
    <>
      <PaginaCabecalho
        titulo="Chamados de frota"
        subtitulo="Mensagens do WhatsApp e do app do condutor viram chamados com categoria, prioridade, prazo e responsável."
        acoes={<AvisoSimulado />}
      />

      <nav aria-label="Filtrar por categoria" className="flex flex-wrap gap-2">
        {['Todas', ...GRUPOS_CHAMADO].map((c) => {
          const on = (grupo ?? 'Todas') === c;
          return (
            <Link
              key={c}
              href={url({ grupo: c === 'Todas' ? '' : c })}
              scroll={false}
              aria-current={on ? 'true' : undefined}
              className={cx(
                'inline-flex min-h-11 items-center rounded-full px-4 text-sm',
                on ? 'bg-ink font-bold text-white' : 'border border-border bg-white font-semibold',
              )}
            >
              {c}
            </Link>
          );
        })}
      </nav>

      <section aria-label="Indicadores" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard rotulo="Abertos" valor={String(resumo.abertos)} />
        <KpiCard rotulo="Primeira resposta" valor={resumo.primeiraResposta} destaque="média" />
        <KpiCard rotulo="Dentro do prazo" valor={resumo.dentroDoPrazo} tom="sucesso" />
        <KpiCard rotulo="Causa mais comum" valor={resumo.causaMaisComum} />
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-4">
          {COLUNAS_CHAMADO.map((col) => {
            const cards = chamados.filter((c) => c.coluna === col.id);
            return (
              <section
                key={col.id}
                aria-labelledby={`col-${col.id}`}
                className="flex flex-col gap-3 rounded-xl bg-white/60 p-3"
              >
                <div className="flex items-center justify-between">
                  <h2 id={`col-${col.id}`} className="font-bold text-ink">
                    {col.rotulo}
                  </h2>
                  <span className="rounded-full bg-background px-2 text-sm font-semibold text-muted-foreground">
                    {cards.length}
                  </span>
                </div>
                {cards.length === 0 && (
                  <p className="text-sm text-muted-foreground">Nenhum chamado.</p>
                )}
                {cards.map((c) => (
                  <Link
                    key={c.id}
                    href={url({ sel: String(c.numero) })}
                    scroll={false}
                    aria-current={c.numero === atual.numero ? 'true' : undefined}
                    className={cx(
                      'flex flex-col gap-1 rounded-xl bg-white p-3 text-sm shadow-sm',
                      c.numero === atual.numero
                        ? 'border-2 border-primary'
                        : 'border-2 border-transparent hover:border-border',
                    )}
                  >
                    <span className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      #{c.numero} · {CANAIS[c.canal]}
                      <StatusBadge tom={PRIORIDADE_CHAMADO[c.prioridade].tom}>
                        {PRIORIDADE_CHAMADO[c.prioridade].rotulo}
                      </StatusBadge>
                    </span>
                    <span className="font-semibold text-ink">{c.titulo}</span>
                    <span className="text-xs text-muted-foreground">
                      {c.placa ? formatarPlaca(c.placa) : 'sem veículo'} · {c.filial ?? '—'}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {c.categoria} · {c.prazo}
                    </span>
                  </Link>
                ))}
              </section>
            );
          })}
        </div>

        <Secao className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xl font-bold text-ink">Chamado #{atual.numero}</h2>
            <StatusBadge tom={PRIORIDADE_CHAMADO[atual.prioridade].tom}>
              {PRIORIDADE_CHAMADO[atual.prioridade].rotulo}
            </StatusBadge>
          </div>
          <div className="flex flex-col gap-1">
            <span className="text-xs font-semibold text-muted-foreground">
              Mensagem original · {CANAIS[atual.canal]}
            </span>
            <p className="rounded-lg bg-background p-3 text-sm">{atual.descricao}</p>
            <span className="text-xs text-muted-foreground">
              {atual.abertoPor} · {formatarDataHora(atual.abertoEm)}
            </span>
          </div>
          <dl className="grid grid-cols-[110px_1fr] gap-x-3 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Categoria</dt>
            <dd className="flex flex-wrap items-center gap-2 font-semibold">
              {atual.categoria} <StatusBadge tom="ia">sugerida pela IA</StatusBadge>
            </dd>
            <dt className="text-muted-foreground">Veículo</dt>
            <dd className="font-semibold">
              {atual.placa ? formatarPlaca(atual.placa) : '—'} · {atual.filial ?? '—'}
            </dd>
            <dt className="text-muted-foreground">Prazo</dt>
            <dd className="font-semibold">{atual.prazo}</dd>
            <dt className="text-muted-foreground">Responsável</dt>
            <dd className="font-semibold">{atual.responsavel ?? 'sem responsável'}</dd>
          </dl>
          <p className="text-xs text-muted-foreground">
            R10: a categoria sugerida só vale depois que a gestão confirma.
          </p>
          <TextAreaField
            id="resposta"
            rotulo="Responder ao condutor (vai pelo WhatsApp)"
            rows={3}
            defaultValue={`Oi, ${atual.abertoPor.split(' ')[0]}. Já estamos cuidando do seu chamado.`}
          />
          <div className="flex flex-wrap gap-2">
            <button type="button" className={buttonVariants()}>
              Enviar e mover para andamento
            </button>
            {podeOs && (
              <Link href={`${url({})}#nova-os`} className={buttonVariants({ variant: 'outline' })}>
                Abrir OS deste chamado
              </Link>
            )}
          </div>
        </Secao>
      </div>

      <Secao>
        <SecaoCabecalho
          titulo="Ordens de serviço"
          descricao="Cadastro manual pela gestão de frota. Cada OS liga o serviço ao veículo e ao chamado de origem."
          acao={<AvisoSimulado texto="lista simulada" />}
        />
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
          <DataTable<OrdemServico>
            legenda="Ordens de serviço"
            linhas={ordens}
            chaveLinha={(o) => o.id}
            vazio="Nenhuma OS cadastrada."
            colunas={[
              { chave: 'n', titulo: 'OS', render: (o) => <strong>#{o.numero}</strong> },
              { chave: 'data', titulo: 'Data', render: (o) => formatarData(o.data) },
              {
                chave: 'placa',
                titulo: 'Veículo',
                render: (o) => (
                  <Link
                    href={`/veiculos/${o.placa}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {formatarPlaca(o.placa)}
                  </Link>
                ),
              },
              {
                chave: 'servico',
                titulo: 'Serviço',
                render: (o) => (
                  <span className="flex flex-col">
                    <span className="font-semibold">{o.descricao}</span>
                    <span className="text-xs text-muted-foreground">
                      {TIPO_OS_ROTULOS[o.tipo]} · {o.prestador ?? 'sem prestador'}
                    </span>
                  </span>
                ),
              },
              {
                chave: 'chamado',
                titulo: 'Chamado',
                render: (o) => (o.chamadoNumero ? `#${o.chamadoNumero}` : '—'),
              },
              {
                chave: 'valor',
                titulo: 'Valor',
                alinhar: 'direita',
                render: (o) => formatarMoeda(o.custo),
              },
              { chave: 'por', titulo: 'Cadastrada por', render: (o) => o.criadoPor },
            ]}
          />
          {podeOs ? (
            <section aria-labelledby="nova-os" className="rounded-xl bg-background p-4">
              <h3 id="nova-os" className="mb-3 font-bold text-ink">
                Cadastrar OS manualmente
              </h3>
              <FormAcao acao={acaoCadastrarOs} botao="Cadastrar OS" rotulos={ROTULOS_OS}>
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    id="os-placa"
                    name="placa"
                    rotulo="Placa"
                    required
                    defaultValue={atual.placa ?? ''}
                    autoComplete="off"
                  />
                  <SelectField
                    id="os-tipo"
                    name="tipo"
                    rotulo="Tipo"
                    defaultValue={atual.categoria === 'Pneus' ? 'pneus' : 'corretiva'}
                    opcoes={MANUTENCAO_TIPOS.map((t) => ({ valor: t, rotulo: TIPO_OS_ROTULOS[t] }))}
                  />
                </div>
                <TextAreaField
                  id="os-descricao"
                  name="descricao"
                  rotulo="Serviço"
                  rows={2}
                  required
                  defaultValue={atual.titulo}
                />
                <TextField id="os-prestador" name="prestador" rotulo="Prestador (opcional)" />
                <div className="grid grid-cols-2 gap-3">
                  <TextField
                    id="os-custo"
                    name="custo"
                    rotulo="Valor (R$)"
                    inputMode="decimal"
                    defaultValue="0"
                  />
                  <TextField
                    id="os-km"
                    name="km"
                    rotulo="Hodômetro (opcional)"
                    inputMode="numeric"
                  />
                  <TextField
                    id="os-data"
                    name="data"
                    rotulo="Data"
                    type="date"
                    defaultValue="2026-11-28"
                  />
                  <TextField
                    id="os-chamado"
                    name="chamado"
                    rotulo="Chamado (opcional)"
                    defaultValue={String(atual.numero)}
                  />
                </div>
              </FormAcao>
            </section>
          ) : (
            <p className="text-sm text-muted-foreground">
              Seu perfil só consulta as ordens de serviço.
            </p>
          )}
        </div>
      </Secao>
    </>
  );
}
