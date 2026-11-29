// Lista de veículos da gestão (gVeics, protótipo v14): KPIs, chips por departamento, busca,
// tabela com as colunas do protótipo e paginação. Server Component (sem estado no navegador).
import {
  Badge,
  Button,
  Input,
  KpiCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
  buttonVariants,
  cn,
} from '@frota/ui';
import Link from 'next/link';
import { formatarKm, formatarPercentual, formatarPlaca } from '@/lib/formatar';
import type { LinhaSemana, VeiculoGestao } from '@/lib/veiculos-api/api';
import {
  ROTULO_FROTA,
  SELO_C2,
  SELO_CRLV,
  nomesCondutores,
  textoRevisao,
  urlLista,
  type ChipDepartamento,
  type KpisVeiculos as Kpis,
  type Pagina,
} from '@/lib/veiculos-api/apresentacao';

/** `empresa`, `filial_id` e `departamento` vêm do filtro global do topo (os chips usam o setor). */
export type FiltrosLista = Partial<
  Record<'busca' | 'situacao' | 'departamento' | 'pagina' | 'empresa' | 'filial_id', string>
>;

export function KpisVeiculos({ kpis }: { kpis: Kpis }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
      <KpiCard
        rotulo="Veículos"
        valor={kpis.total}
        rodape={`${kpis.proprios} próprios · ${kpis.locados} locados`}
      />
      <KpiCard
        rotulo="Checklist em dia"
        valor={kpis.checklistEmDia}
        rodape={
          kpis.percentualChecklist === null
            ? 'sem veículos'
            : `${formatarPercentual(kpis.percentualChecklist)} da frota`
        }
      />
      <KpiCard
        rotulo="Bloqueados"
        valor={kpis.bloqueados}
        tom={kpis.bloqueados ? 'critico' : 'neutro'}
        destaque={kpis.bloqueados ? 'cartão ou checklist bloqueado' : undefined}
      />
      <KpiCard rotulo="Emprestados" valor={kpis.emprestados} rodape="vínculo do Prime" />
      <KpiCard
        rotulo="Sem CRLV"
        valor={kpis.semCrlv}
        tom={kpis.semCrlv ? 'atencao' : 'neutro'}
        destaque={kpis.semCrlv ? 'envie o documento na ficha' : undefined}
      />
    </div>
  );
}

export function FiltrosVeiculos({
  chips,
  filtros,
}: {
  chips: ChipDepartamento[];
  filtros: FiltrosLista;
}) {
  const situacao = filtros.situacao ?? 'ativo';
  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Departamentos" className="flex flex-wrap gap-2">
        {chips.map((c) => {
          const ativo = (filtros.departamento ?? '') === c.id;
          return (
            <Link
              key={c.id || 'todos'}
              href={urlLista(filtros, { departamento: c.id || undefined, pagina: undefined })}
              aria-current={ativo ? 'page' : undefined}
              className={cn(
                buttonVariants({ variant: ativo ? 'default' : 'outline', size: 'sm' }),
                'min-h-11 rounded-full tabular-nums',
              )}
            >
              {c.rotulo} · {c.total}
            </Link>
          );
        })}
      </nav>
      <form method="get" action="/veiculos" className="flex flex-wrap items-end gap-2">
        {(['empresa', 'filial_id', 'departamento'] as const).map(
          (chave) =>
            filtros[chave] && (
              <input key={chave} type="hidden" name={chave} value={filtros[chave]} />
            ),
        )}
        <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">
          <span className="font-medium">Buscar</span>
          <Input
            name="busca"
            placeholder="Placa, marca ou modelo"
            defaultValue={filtros.busca}
            className="h-11"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">Situação</span>
          <select
            name="situacao"
            defaultValue={situacao}
            className="h-11 rounded-md border border-input bg-background px-3"
          >
            <option value="ativo">Ativo</option>
            <option value="inativo">Inativo</option>
          </select>
        </label>
        <Button type="submit">Filtrar</Button>
      </form>
    </div>
  );
}

function SeloC2({ linha }: { linha: LinhaSemana | undefined }) {
  if (!linha) return <span className="text-muted-foreground">—</span>;
  const s = SELO_C2[linha.status];
  return <Badge variant={s.tom}>{s.rotulo}</Badge>;
}

export function TabelaVeiculos({
  pagina,
  semana,
}: {
  pagina: Pagina<VeiculoGestao>;
  semana: ReadonlyMap<string, LinhaSemana>;
}) {
  if (pagina.total === 0) {
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        Nenhum veículo com esses filtros.
      </p>
    );
  }
  return (
    <TooltipProvider>
      <div className="overflow-x-auto rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Placa</TableHead>
              <TableHead>Modelo</TableHead>
              <TableHead>Frota</TableHead>
              <TableHead>Filial</TableHead>
              <TableHead>Departamento</TableHead>
              <TableHead>Condutores</TableHead>
              <TableHead className="text-right">Hodômetro</TableHead>
              <TableHead>Checklist</TableHead>
              <TableHead>Próxima revisão</TableHead>
              <TableHead>CRLV</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pagina.itens.map((v) => {
              const nomes = nomesCondutores(v);
              const crlv = SELO_CRLV[v.crlv.situacao];
              return (
                <TableRow key={v.id} className="relative cursor-pointer">
                  <TableCell className="font-bold">
                    {/* o link cobre a linha inteira (after:inset-0) */}
                    <Link
                      href={`/veiculos/${v.id}`}
                      className="inline-flex min-h-11 items-center after:absolute after:inset-0"
                    >
                      {formatarPlaca(v.placa)}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {v.marca} {v.modelo}
                  </TableCell>
                  <TableCell>{ROTULO_FROTA[v.frota]}</TableCell>
                  <TableCell>{v.filial.nome}</TableCell>
                  <TableCell>{v.departamento?.nome ?? '—'}</TableCell>
                  <TableCell>
                    {nomes ? (
                      <span className="flex items-center gap-2">
                        <span className="line-clamp-1">{nomes}</span>
                        {v.condutores.length > 1 && (
                          <Badge variant="neutro" className="tabular-nums">
                            {v.condutores.length}
                          </Badge>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">sem condutor</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatarKm(v.kmAtual)}</TableCell>
                  <TableCell>
                    <SeloC2 linha={semana.get(v.id)} />
                  </TableCell>
                  <TableCell>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <span className="relative z-10 tabular-nums">
                          {textoRevisao(v.revisao)}
                        </span>
                      </TooltipTrigger>
                      <TooltipContent>Estimativa pelo km/dia dos últimos 90 dias</TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Badge variant={crlv.tom}>{crlv.rotulo}</Badge>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </TooltipProvider>
  );
}

export function PaginacaoVeiculos({
  pagina,
  filtros,
}: {
  pagina: Pagina<VeiculoGestao>;
  filtros: FiltrosLista;
}) {
  if (pagina.paginas <= 1) return null;
  const link = (n: number) => urlLista(filtros, { pagina: n > 1 ? String(n) : undefined });
  return (
    <nav aria-label="Paginação" className="flex items-center justify-end gap-2 text-sm">
      {pagina.pagina > 1 && (
        <Link href={link(pagina.pagina - 1)} className={buttonVariants({ variant: 'outline' })}>
          Anterior
        </Link>
      )}
      <span className="tabular-nums text-muted-foreground">
        Página {pagina.pagina} de {pagina.paginas}
      </span>
      {pagina.pagina < pagina.paginas && (
        <Link href={link(pagina.pagina + 1)} className={buttonVariants({ variant: 'outline' })}>
          Próxima
        </Link>
      )}
    </nav>
  );
}
