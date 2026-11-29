import { Card, CardContent, EstadoVazio, PaginaCabecalho, buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { EconomiaPreco } from '@/components/economia-preco';
import { ApiError, type Economia } from '@/lib/economia/api';
import {
  PERIODOS,
  hrefPeriodo,
  lerFiltros,
  rotuloPeriodo,
  type Busca,
} from '@/lib/economia/apresentacao';
import { obterEconomiaApi } from '@/lib/economia/cliente';
import { exigirEscopo } from '@/lib/permissao';

export const metadata: Metadata = { title: 'Economia de preço' };
export const dynamic = 'force-dynamic';

export default async function EconomiaPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return <EstadoVazio titulo="Sem permissão" descricao="Seu perfil não vê o painel." />;

  const busca = await searchParams;
  const agora = new Date();
  const { periodo, filtros } = lerFiltros(busca, agora);
  let dados: Economia | null = null;
  let erro: string | null = null;
  try {
    dados = await obterEconomiaApi().obter(filtros);
  } catch (e) {
    erro = e instanceof ApiError ? e.message : 'Não foi possível carregar os indicadores.';
  }

  return (
    <>
      <PaginaCabecalho
        titulo="Economia de preço"
        subtitulo={`Preço pago × postos da rede credenciada · ${rotuloPeriodo(filtros)} · Prime`}
        acoes={
          <nav aria-label="Período" className="flex flex-wrap gap-2">
            {PERIODOS.map((p) => (
              <Link
                key={p.valor}
                href={hrefPeriodo(busca, p.valor)}
                aria-current={p.valor === periodo ? 'page' : undefined}
                className={cn(
                  buttonVariants({ variant: p.valor === periodo ? 'default' : 'outline' }),
                  'h-11',
                )}
              >
                {p.rotulo}
              </Link>
            ))}
          </nav>
        }
      />
      {dados ? (
        <EconomiaPreco dados={dados} agora={agora} />
      ) : (
        <Card>
          <CardContent className="flex flex-col items-start gap-3 text-sm">
            <p>Não foi possível carregar os indicadores. Tente de novo.</p>
            {erro && <p className="text-muted-foreground">{erro}</p>}
            <Link href={hrefPeriodo(busca, periodo ?? '6m')} className={buttonVariants()}>
              Tentar de novo
            </Link>
          </CardContent>
        </Card>
      )}
    </>
  );
}
