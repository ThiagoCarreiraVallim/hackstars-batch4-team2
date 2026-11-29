// Abas do relatório gerencial, com os dados da API (lib/relatorios/tela.ts). Server Components;
// o gráfico é o wrapper client do @frota/ui (props serializáveis).
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EstadoVazio,
  GraficoBarras,
  KpiCard,
  OrigemBadge,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cx,
} from '@frota/ui';
import type { ReactNode } from 'react';
import { varianteChecklist, varianteGasto } from '@/lib/metas/agregar';
import { formatarMoeda, formatarPercentual, formatarPlaca } from '@/lib/formatar';
import type { ResultadoFilialTela } from '@/lib/metas/agregar';
import {
  CATEGORIAS,
  ROTULO_CATEGORIA,
  type DadosBloqueios,
  type DadosGastos,
  type LinhaFilial,
} from '@/lib/relatorios/tela';

const COR: Record<(typeof CATEGORIAS)[number], string> = {
  combustivel: 'var(--chart-1)',
  manutencao: 'var(--chart-2)',
  locacao: 'var(--chart-3)',
};
const CONFIG = Object.fromEntries(
  CATEGORIAS.map((c) => [c, { label: ROTULO_CATEGORIA[c], color: COR[c] }]),
);
/** Fonte do custo no selo. Sem planilha (`simulado`), a tela não etiqueta o dado (#88). */
function rotuloCusto(categoria: string, origem: 'planilha' | 'simulado'): string {
  return origem === 'planilha' ? `${categoria} · planilha do cliente` : categoria;
}

function Barra({ fracao, classe = 'bg-primary' }: { fracao: number; classe?: string }) {
  const w = Math.max(0, Math.min(1, fracao)) * 100;
  return (
    <span className="block h-2 w-full rounded-full bg-background" aria-hidden="true">
      <span className={cx('block h-2 rounded-full', classe)} style={{ width: `${w}%` }} />
    </span>
  );
}

function Cartao({
  titulo,
  descricao,
  children,
}: {
  titulo: string;
  descricao?: string;
  children: ReactNode;
}) {
  return (
    <Card className="gap-3">
      <CardHeader>
        <CardTitle className="text-base text-ink">
          <h2>{titulo}</h2>
        </CardTitle>
        {descricao && <CardDescription>{descricao}</CardDescription>}
      </CardHeader>
      <CardContent className="px-2 sm:px-6">{children}</CardContent>
    </Card>
  );
}

export const SemDados = () => (
  <EstadoVazio titulo="Sem dados no período." descricao="Troque o período ou os filtros." />
);

export function AbaGastos({ dados, rotuloPeriodo }: { dados: DadosGastos; rotuloPeriodo: string }) {
  const t = dados.total;
  if (t.gasto === 0) return <SemDados />;
  return (
    <>
      <section
        aria-label="Gastos por categoria"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <KpiCard rotulo="Gasto total" valor={formatarMoeda(t.gasto)} destaque={rotuloPeriodo} />
        {CATEGORIAS.map((c) => (
          <KpiCard
            key={c}
            rotulo={ROTULO_CATEGORIA[c]}
            valor={formatarMoeda(t[c])}
            destaque={`${formatarPercentual(t.gasto ? t[c] / t.gasto : 0)} do total`}
          />
        ))}
      </section>
      <Cartao titulo="Evolução do gasto" descricao="Combustível, manutenção e locação por mês.">
        <GraficoBarras
          dados={dados.serie}
          config={CONFIG}
          rotulo="Gasto por mês e categoria"
          chaveX="rotulo"
          series={[...CATEGORIAS]}
          empilhado
          formato="moeda"
        />
        <p className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <OrigemBadge origem="prime" atualizado="combustível · cartão" />
          <OrigemBadge
            origem="manual"
            atualizado={rotuloCusto('manutenção', dados.origem.manutencao)}
          />
          <OrigemBadge origem="fatura" atualizado={rotuloCusto('locação', dados.origem.locacao)} />
        </p>
      </Cartao>
    </>
  );
}

export function AbaFiliais({ linhas }: { linhas: LinhaFilial[] }) {
  if (linhas.length === 0) return <SemDados />;
  const max = Math.max(...linhas.map((l) => l.gasto), 1);
  return (
    <Cartao titulo="Comparativo por filial" descricao="Ordenado pelo maior gasto no período.">
      <Table className="min-w-[760px]">
        <TableHeader>
          <TableRow>
            <TableHead>Filial</TableHead>
            {CATEGORIAS.map((c) => (
              <TableHead key={c} className="text-right">
                {ROTULO_CATEGORIA[c]}
              </TableHead>
            ))}
            <TableHead className="text-right">Total</TableHead>
            <TableHead className="w-40">Gasto relativo</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((l) => (
            <TableRow key={l.filialId}>
              <TableCell className="font-semibold text-ink">{l.filial}</TableCell>
              {CATEGORIAS.map((c) => (
                <TableCell key={c} className="text-right tabular-nums">
                  {formatarMoeda(l[c])}
                </TableCell>
              ))}
              <TableCell className="text-right font-bold tabular-nums">
                {formatarMoeda(l.gasto)}
              </TableCell>
              <TableCell>
                <Barra fracao={l.gasto / max} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Cartao>
  );
}

const pctTexto = (p: number | null) => (p === null ? '—' : `${p}%`);

export function AbaMetas({ linhas }: { linhas: ResultadoFilialTela[] }) {
  if (linhas.length === 0) return <SemDados />;
  return (
    <Cartao
      titulo="Metas e resultados por filial"
      descricao="Realizado em % da meta (100% = meta). Da melhor para a pior filial."
    >
      <Table className="min-w-[680px]">
        <TableHeader>
          <TableRow>
            <TableHead>Filial</TableHead>
            <TableHead className="text-right">Combustível (L)</TableHead>
            <TableHead className="text-right">Manutenção</TableHead>
            <TableHead className="text-right">Custo por km</TableHead>
            <TableHead className="text-right">Checklist em dia</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((l) => (
            <TableRow key={l.filialId}>
              <TableCell className="font-semibold text-ink">
                {l.cidade}
                {l.empresa && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {l.empresa}
                  </span>
                )}
              </TableCell>
              {[l.pct.combustivel, l.pct.manutencao, l.pct.custoKm].map((p, i) => (
                <TableCell key={i} className="text-right">
                  <Badge variant={varianteGasto(p)}>{pctTexto(p)}</Badge>
                </TableCell>
              ))}
              <TableCell className="text-right">
                <Badge variant={varianteChecklist(l.pct.checklists, l.pct.metaChecklist)}>
                  {pctTexto(l.pct.checklists)}
                </Badge>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Cartao>
  );
}

export function AbaBloqueios({
  dados,
  rotuloPeriodo,
}: {
  dados: DadosBloqueios;
  rotuloPeriodo: string;
}) {
  if (dados.total === 0)
    return (
      <EstadoVazio
        titulo="Nenhum bloqueio neste período."
        descricao="Nenhuma tentativa de abastecimento recusada no Prime."
      />
    );
  const maxMotivo = Math.max(...dados.porMotivo.map((m) => m.total), 1);
  const motivo = dados.porMotivo[0];
  return (
    <>
      <section aria-label="Indicadores de bloqueio" className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          rotulo="Tentativas recusadas"
          valor={dados.total.toLocaleString('pt-BR')}
          destaque={rotuloPeriodo}
        />
        <KpiCard rotulo="Veículos com recusa" valor={dados.veiculos.toLocaleString('pt-BR')} />
        <KpiCard
          rotulo="Motivo mais comum"
          valor={motivo?.motivo ?? '—'}
          destaque={motivo ? `${motivo.total} recusa(s)` : undefined}
        />
      </section>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Cartao
          titulo="Recusas por veículo"
          descricao="Tentativas de abastecimento recusadas no Prime (F04)."
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Placa</TableHead>
                <TableHead>Filial</TableHead>
                <TableHead className="text-right">Recusas</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dados.porVeiculo.slice(0, 30).map((v) => (
                <TableRow key={`${v.placa}-${v.filial}`}>
                  <TableCell className="font-semibold text-ink">{formatarPlaca(v.placa)}</TableCell>
                  <TableCell>{v.filial}</TableCell>
                  <TableCell className="text-right tabular-nums">{v.total}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {dados.porVeiculo.length > 30 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Mostrando os 30 com mais recusas de {dados.porVeiculo.length}.
            </p>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            <OrigemBadge origem="prime" atualizado="recusas · F04" />
          </p>
        </Cartao>
        <Cartao titulo="Por motivo">
          <ul className="flex flex-col gap-3">
            {dados.porMotivo.map((m) => (
              <li key={m.motivo} className="flex flex-col gap-1">
                <span className="flex justify-between gap-2 text-sm">
                  <span>{m.motivo}</span>
                  <strong className="tabular-nums">{m.total}</strong>
                </span>
                <Barra fracao={m.total / maxMotivo} />
              </li>
            ))}
          </ul>
        </Cartao>
      </div>
    </>
  );
}
