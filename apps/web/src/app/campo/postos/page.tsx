import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CardExtrato, CardUltimoAbastecimento } from '@/components/campo/extrato';
import { CardPostos, CardRegras } from '@/components/campo/lista-postos';
import { CardCarregando } from '@/components/campo/estados';
import { EstadoContexto, SemVeiculo } from '@/components/campo/estado-contexto';
import { buscarExtrato, lerPagina, type Extrato } from '@/lib/campo/abastecimentos';
import { obterCampoApi, type RegraCampo } from '@/lib/campo/api';
import { carregar, type Carga } from '@/lib/campo/carga';
import { contextoDaPagina } from '@/lib/campo/contexto';
import { buscarRecomendacao, type Recomendacao } from '@/lib/campo/postos';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Postos' };

type Busca = { pagina?: string | string[] };

async function Postos({
  carga,
  cidade,
}: {
  carga: Promise<Carga<Recomendacao>>;
  cidade: string | null;
}) {
  return <CardPostos carga={await carga} cidade={cidade} />;
}

async function Ultimo({ carga }: { carga: Promise<Carga<Extrato>> }) {
  return <CardUltimoAbastecimento carga={await carga} />;
}

async function ExtratoVeiculo({ carga, placa }: { carga: Promise<Carga<Extrato>>; placa: string }) {
  return <CardExtrato carga={await carga} placa={placa} />;
}

async function Regras({
  carga,
  veiculo,
}: {
  carga: Promise<Carga<RegraCampo | null>>;
  veiculo: { modelo: string; capacidadeTanqueL: number | null };
}) {
  return <CardRegras carga={await carga} veiculo={veiculo} />;
}

export default async function PostosPage({ searchParams }: { searchParams: Promise<Busca> }) {
  const ctx = await contextoDaPagina(true);
  if (ctx.tipo !== 'ok') return <EstadoContexto ctx={ctx} />;
  const veiculo = ctx.veiculoAtual;
  if (!veiculo) return <SemVeiculo />;

  const pagina = lerPagina((await searchParams).pagina);
  const api = obterCampoApi('pagina');
  // Disparadas juntas; cada card espera só a sua (o erro de um não derruba os outros).
  const postos = carregar(() =>
    buscarRecomendacao(api, { cidade: ctx.filial, combustivel: veiculo.combustivel }),
  );
  const extrato = carregar(() => buscarExtrato(api, veiculo.id, pagina));
  const regra = carregar(() => api.regraVigente(veiculo.id));

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-xl font-bold text-ink">Postos</h1>
      <Suspense fallback={<CardCarregando />}>
        <Postos carga={postos} cidade={ctx.filial} />
      </Suspense>
      <Suspense fallback={<CardCarregando />}>
        <Ultimo carga={extrato} />
      </Suspense>
      <Suspense fallback={<CardCarregando linhas={5} />}>
        <ExtratoVeiculo carga={extrato} placa={veiculo.placa} />
      </Suspense>
      <Suspense fallback={<CardCarregando linhas={2} />}>
        <Regras carga={regra} veiculo={veiculo} />
      </Suspense>
    </div>
  );
}
