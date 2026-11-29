import { can } from '@frota/auth';
import { EstadoVazio } from '@frota/ui';
import type { Metadata } from 'next';
import { randomUUID } from 'node:crypto';
import { EstadoContexto, SemVeiculo } from '@/components/campo/estado-contexto';
import { ErroCard } from '@/components/campo/estados';
import { TelaPassagem } from '@/components/campo/passagem';
import { obterCampoApi } from '@/lib/campo/api';
import { contextoDaPagina } from '@/lib/campo/contexto';
import { carregarPassagem, lerModo } from '@/lib/campo/passagem';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Peguei ou devolvi o veículo' };
export const dynamic = 'force-dynamic';

export default async function PassagemPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!can(await obterSessao(), 'checklists:criar'))
    return <EstadoVazio titulo="Seu perfil não pode ver isto." />;
  const ctx = await contextoDaPagina();
  if (ctx.tipo !== 'ok') return <EstadoContexto ctx={ctx} />;
  if (!ctx.veiculoAtual) return <SemVeiculo />;

  const modo = lerModo(await searchParams);
  const carga = await carregarPassagem(obterCampoApi('pagina'), {
    condutorId: ctx.condutorId,
    veiculo: ctx.veiculoAtual,
  });
  if (!carga.ok)
    return <ErroCard secao="o veículo e quem está com ele" proibido={carga.proibido} />;
  return <TelaPassagem modo={modo} dados={carga.dados} chave={randomUUID()} meuNome={ctx.nome} />;
}
