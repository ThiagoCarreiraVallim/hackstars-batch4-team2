// Ficha do veículo (gFicha, protótipo v14): cabeçalho, 5 KPIs, abas (condutores, checklists,
// abastecimentos, chamados, bloqueios, linha do tempo) e cartão do CRLV. Server Component: as
// ações (diálogos) entram prontas por props, já filtradas pela permissão no servidor.
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  KpiCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  cn,
} from '@frota/ui';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  formatarAno,
  formatarData,
  formatarDataHora,
  formatarKm,
  formatarKmPorLitro,
  formatarMoeda,
  formatarPlaca,
  tempoRelativo,
} from '@/lib/formatar';
import type {
  ChecklistResumo,
  CondutorFicha,
  DadosAbas,
  Ficha,
  LinhaSemana,
} from '@/lib/veiculos-api/api';
import {
  SELO_C2,
  SELO_CRLV,
  SELO_VENCIMENTO_CRLV,
  prazoRevisao,
  textoPrazoC2,
} from '@/lib/veiculos-api/apresentacao';

const COMBUSTIVEL: Record<string, string> = {
  gasolina: 'gasolina',
  etanol: 'etanol',
  diesel: 'diesel',
  flex: 'flex',
};

const CNH: Record<
  CondutorFicha['cnhSituacao'],
  { rotulo: string; tom: 'ok' | 'atencao' | 'critico' | 'neutro' }
> = {
  valida: { rotulo: 'válida', tom: 'ok' },
  vence_30d: { rotulo: 'vence em 30 dias', tom: 'atencao' },
  vencida: { rotulo: 'vencida', tom: 'critico' },
  sem_dado: { rotulo: 'sem dado', tom: 'neutro' },
};

const dataDoDia = (iso: string) => formatarData(new Date(`${iso}T12:00:00Z`));
const mesAno = (d: Date) =>
  new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Cuiaba',
    month: 'short',
    year: 'numeric',
  }).format(d);

function Vazio({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
      {children}
    </p>
  );
}

function SeloC2({ linha }: { linha: LinhaSemana | undefined }) {
  if (!linha) return <Badge variant="neutro">Checklist —</Badge>;
  const s = SELO_C2[linha.status];
  return <Badge variant={s.tom}>Checklist · {s.rotulo}</Badge>;
}

export function CabecalhoFicha({ ficha, semana }: { ficha: Ficha; semana?: LinhaSemana }) {
  const vencimento = SELO_VENCIMENTO_CRLV[ficha.crlv.situacaoVencimento];
  const detalhes = [
    `${ficha.marca} ${ficha.modelo}`,
    ficha.combustivel ? (COMBUSTIVEL[ficha.combustivel] ?? ficha.combustivel) : null,
    ficha.capacidadeTanqueL ? `tanque de ${Math.round(ficha.capacidadeTanqueL)} L` : null,
    ficha.ano === null ? formatarAno(null) : `ano ${ficha.ano}`,
  ].filter(Boolean);
  return (
    <Card>
      <CardContent className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-sm text-muted-foreground">
            {ficha.departamento?.nome ?? 'Sem departamento'} · frota{' '}
            {ficha.frota === 'propria' ? 'própria' : 'locada'} · {ficha.filial.nome}
          </p>
          <h1 className="text-4xl font-bold tracking-tight text-ink">
            {formatarPlaca(ficha.placa)}
          </h1>
          <p className="text-muted-foreground">{detalhes.join(' · ')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SeloC2 linha={semana} />
          <Badge variant={vencimento.tom}>CRLV · {vencimento.rotulo}</Badge>
          {ficha.cartaoStatus === 'bloqueado' && (
            <Badge variant="critico">
              Cartão bloqueado{ficha.cartaoMotivo ? `: ${ficha.cartaoMotivo}` : ''}
            </Badge>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

export function KpisFicha({
  ficha,
  semana,
  acaoIntervalo,
}: {
  ficha: Ficha;
  semana?: LinhaSemana;
  acaoIntervalo?: ReactNode;
}) {
  const c2 = semana ? SELO_C2[semana.status] : null;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <KpiCard
        rotulo="Hodômetro"
        valor={formatarKm(ficha.kmAtual)}
        rodape={
          ficha.kmNoMes === null
            ? 'sem abastecimento no mês'
            : `+${formatarKm(ficha.kmNoMes)} no mês`
        }
      />
      <KpiCard
        rotulo="Consumo médio"
        valor={ficha.consumoKmL === null ? '—' : formatarKmPorLitro(ficha.consumoKmL)}
        rodape="pelos últimos 90 dias"
      />
      <KpiCard
        rotulo="Gasto com combustível"
        valor={formatarMoeda(ficha.gastoCombustivelMes)}
        rodape={`${ficha.abastecimentosMes} abastecimento${ficha.abastecimentosMes === 1 ? '' : 's'} no mês`}
      />
      <KpiCard
        rotulo="Próxima revisão"
        valor={formatarKm(ficha.revisao.kmAlvo)}
        destaque={
          <span className="flex items-center gap-2">
            {prazoRevisao(ficha.revisao)} <Badge variant="info">estimado</Badge>
          </span>
        }
        rodape={acaoIntervalo}
      />
      <KpiCard
        rotulo="Checklist da semana"
        valor={c2 ? c2.rotulo : '—'}
        tom={c2 ? (c2.tom === 'ok' ? 'sucesso' : c2.tom) : 'neutro'}
        rodape={semana ? textoPrazoC2(semana.prazo) : 'sem dado do checklist semanal'}
      />
    </div>
  );
}

export function CartaoCrlv({ ficha, acoes }: { ficha: Ficha; acoes?: ReactNode }) {
  const doc = ficha.crlv.documento;
  const vencimento = SELO_VENCIMENTO_CRLV[ficha.crlv.situacaoVencimento];
  const liberacao = SELO_CRLV[ficha.crlv.situacao];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Documento do veículo (CRLV)</CardTitle>
        <CardDescription>O condutor só vê o CRLV depois de liberado.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap gap-2">
          <Badge variant={vencimento.tom}>{vencimento.rotulo}</Badge>
          <Badge variant={liberacao.tom}>{liberacao.rotulo}</Badge>
        </div>
        <dl className="grid grid-cols-2 gap-2">
          <dt className="text-muted-foreground">Validade</dt>
          <dd className="tabular-nums">
            {ficha.crlv.vencimento ? dataDoDia(ficha.crlv.vencimento) : '—'}
          </dd>
          <dt className="text-muted-foreground">Exercício</dt>
          <dd className="tabular-nums">{doc?.exercicio ?? '—'}</dd>
        </dl>
        {doc?.sha256 && (
          <a
            href={`/veiculos/${ficha.id}/crlv`}
            className="inline-flex min-h-11 items-center font-medium text-primary hover:underline"
          >
            Baixar CRLV
          </a>
        )}
        {acoes}
      </CardContent>
    </Card>
  );
}

export const ABAS = [
  'condutores',
  'checklists',
  'abastecimentos',
  'chamados',
  'bloqueios',
  'linha',
] as const;

export function AbasFicha({
  ficha,
  dados,
  aba,
  agora,
  editarCondutores,
  recusarChecklist,
}: {
  ficha: Ficha;
  dados: DadosAbas;
  aba?: string;
  agora: Date;
  /** Diálogo de edição (gestão de frota); ausente = só o aviso de quem vincula. */
  editarCondutores?: ReactNode;
  /** Botão "Recusar e pedir novo" por checklist (gestão com checklists:aprovar). */
  recusarChecklist?: (checklist: ChecklistResumo) => ReactNode;
}) {
  const bloqueios = dados.abastecimentos.filter((a) => a.status === 'recusado');
  const inicial = (ABAS as readonly string[]).includes(aba ?? '') ? aba! : 'condutores';
  return (
    <Tabs defaultValue={inicial} className="gap-4">
      <TabsList className="flex-wrap">
        <TabsTrigger value="condutores">Condutores</TabsTrigger>
        <TabsTrigger value="checklists">Checklists</TabsTrigger>
        <TabsTrigger value="abastecimentos">Abastecimentos</TabsTrigger>
        <TabsTrigger value="chamados">Chamados</TabsTrigger>
        <TabsTrigger value="bloqueios">Bloqueios</TabsTrigger>
        <TabsTrigger value="linha">Linha do tempo</TabsTrigger>
      </TabsList>

      <TabsContent value="condutores" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            O checklist é do veículo: qualquer condutor vinculado pode enviar.
          </p>
          {editarCondutores ?? (
            <p className="text-sm text-muted-foreground">
              Quem vincula condutores é o Gestor de Frota.
            </p>
          )}
        </div>
        {dados.condutores.length === 0 ? (
          <Vazio>Nenhum condutor vinculado.</Vazio>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>Cargo</TableHead>
                <TableHead>Departamento</TableHead>
                <TableHead>Telefones</TableHead>
                <TableHead>CNH</TableHead>
                <TableHead className="text-right">Checklists (90 d)</TableHead>
                <TableHead className="text-right">Abastecimentos (90 d)</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.condutores.map((c) => (
                <TableRow key={c.pessoaId}>
                  <TableCell className="font-medium">
                    {c.nome} {c.principal && <Badge variant="info">principal</Badge>}
                  </TableCell>
                  <TableCell>{c.cargo ?? '—'}</TableCell>
                  <TableCell>{c.departamento ?? '—'}</TableCell>
                  <TableCell className="tabular-nums">{c.telefones.join(', ') || '—'}</TableCell>
                  <TableCell>
                    <span className="flex items-center gap-2 tabular-nums">
                      {c.cnhValidade ? dataDoDia(c.cnhValidade) : '—'}
                      <Badge variant={CNH[c.cnhSituacao].tom}>{CNH[c.cnhSituacao].rotulo}</Badge>
                    </span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{c.checklists90d}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.abastecimentos90d}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TabsContent>

      <TabsContent value="checklists">
        {dados.checklists.length === 0 ? (
          <Vazio>Nenhum checklist para este veículo.</Vazio>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quando</TableHead>
                <TableHead>Quem</TableHead>
                <TableHead className="text-right">Hodômetro</TableHead>
                <TableHead className="text-right">Fotos</TableHead>
                <TableHead>Problemas</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Código</TableHead>
                {recusarChecklist && <TableHead className="sr-only">Ações</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.checklists.map((c) => {
                const recusado = c.prazoSituacao === 'recusado';
                return (
                  <TableRow key={c.id} data-recusado={recusado || undefined}>
                    <TableCell
                      className={cn(
                        'tabular-nums',
                        recusado && 'text-muted-foreground line-through',
                      )}
                    >
                      {formatarDataHora(c.realizadoEm)}
                    </TableCell>
                    <TableCell className={cn(recusado && 'text-muted-foreground line-through')}>
                      {c.condutorNome ?? '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {c.km === null ? '—' : formatarKm(c.km)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{c.fotos.length}</TableCell>
                    <TableCell>{c.itensNok.length ? c.itensNok.join(', ') : 'nenhum'}</TableCell>
                    <TableCell>
                      {recusado ? (
                        <div className="flex flex-col gap-1">
                          <Badge variant="critico">Recusado</Badge>
                          {c.motivoRecusa && (
                            <span className="text-xs text-muted-foreground">{c.motivoRecusa}</span>
                          )}
                        </div>
                      ) : (
                        <Badge
                          variant={
                            c.revisao === 'recusado'
                              ? 'critico'
                              : c.revisao === 'aprovado'
                                ? 'ok'
                                : 'atencao'
                          }
                        >
                          {c.revisao === 'pendente' ? 'em revisão' : c.revisao}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {c.fotos[0] ? c.fotos[0].sha256.slice(0, 8) : '—'}
                    </TableCell>
                    {recusarChecklist && (
                      <TableCell className="text-right">
                        {recusado ? null : recusarChecklist(c)}
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </TabsContent>

      <TabsContent value="abastecimentos" className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">
          <Badge variant="neutro">
            Prime ·{' '}
            {ficha.primeAtualizadoEm
              ? `atualizado ${tempoRelativo(ficha.primeAtualizadoEm, agora)}`
              : 'sem data'}
          </Badge>
        </p>
        {dados.abastecimentos.length === 0 ? (
          <Vazio>Nenhum abastecimento no período.</Vazio>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quando</TableHead>
                <TableHead>Condutor</TableHead>
                <TableHead>Posto</TableHead>
                <TableHead className="text-right">Litros</TableHead>
                <TableHead className="text-right">R$/L</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="text-right">Km</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.abastecimentos.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="tabular-nums">{formatarDataHora(a.ocorridoEm)}</TableCell>
                  <TableCell>{a.condutor ?? '—'}</TableCell>
                  <TableCell>{a.posto}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {a.litros.toLocaleString('pt-BR')}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {a.precoLitro === null ? '—' : formatarMoeda(a.precoLitro)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatarMoeda(a.valor)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {a.km === null ? '—' : formatarKm(a.km)}
                  </TableCell>
                  <TableCell>
                    {a.status === 'aprovado' ? (
                      <Badge variant="ok">Aprovado</Badge>
                    ) : (
                      <span className="flex flex-col gap-1">
                        <Badge variant="critico">Bloqueado</Badge>
                        {a.motivoRecusa && (
                          <span className="text-xs text-muted-foreground">{a.motivoRecusa}</span>
                        )}
                      </span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TabsContent>

      <TabsContent value="chamados">
        {dados.chamados.length === 0 ? (
          <Vazio>Nenhum chamado para este veículo.</Vazio>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Protocolo</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Aberto por</TableHead>
                <TableHead>Situação</TableHead>
                <TableHead>Responsável</TableHead>
                <TableHead className="text-right">Evidências</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.chamados.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-mono text-xs">
                    {c.protocolo ?? c.id.slice(0, 8).toUpperCase()}
                  </TableCell>
                  <TableCell>{c.categoria}</TableCell>
                  <TableCell>{/^[0-9a-f-]{36}$/i.test(c.abertoPor) ? '—' : c.abertoPor}</TableCell>
                  <TableCell>{c.status.replace(/_/g, ' ')}</TableCell>
                  <TableCell>{c.responsavel ?? '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.evidencias ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TabsContent>

      <TabsContent value="bloqueios">
        {bloqueios.length === 0 ? (
          <Vazio>Nenhum bloqueio registrado.</Vazio>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mês</TableHead>
                <TableHead>Condutor</TableHead>
                <TableHead>Regra do Prime</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {bloqueios.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>{mesAno(a.ocorridoEm)}</TableCell>
                  <TableCell>{a.condutor ?? '—'}</TableCell>
                  <TableCell>
                    <Badge variant="critico">
                      {a.motivoRecusa ?? a.codigoBloqueio ?? 'bloqueio do Prime'}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </TabsContent>

      <TabsContent value="linha">
        {dados.eventos.length === 0 ? (
          <Vazio>Nenhum evento registrado.</Vazio>
        ) : (
          <ol className="flex flex-col gap-3">
            {dados.eventos.map((e, i) => (
              <li key={`${e.em.toISOString()}-${i}`} className="flex gap-3 text-sm">
                <span className="w-28 shrink-0 tabular-nums text-muted-foreground">
                  {formatarDataHora(e.em)}
                </span>
                {e.href ? (
                  <Link href={e.href} className="text-primary hover:underline">
                    {e.texto}
                  </Link>
                ) : (
                  <span>{e.texto}</span>
                )}
              </li>
            ))}
          </ol>
        )}
      </TabsContent>
    </Tabs>
  );
}
