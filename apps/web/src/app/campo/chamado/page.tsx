import { can } from '@frota/auth';
import { EstadoVazio } from '@frota/ui';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { EstadoContexto, SemVeiculo } from '@/components/campo/estado-contexto';
import { CardCarregando } from '@/components/campo/estados';
import { MeusChamados } from '@/components/campo/meus-chamados';
import { ChamadoCampoForm } from '@/components/chamado-campo-form';
import { obterCampoApi } from '@/lib/campo/api';
import { contextoDaPagina } from '@/lib/campo/contexto';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Chamados' };
export const dynamic = 'force-dynamic';

export default async function ChamadosCampoPage() {
  if (!can(await obterSessao(), 'chamados:criar'))
    return <EstadoVazio titulo="Seu perfil não pode ver isto." />;
  const ctx = await contextoDaPagina(true);
  if (ctx.tipo !== 'ok') return <EstadoContexto ctx={ctx} />;
  if (!ctx.veiculoAtual) return <SemVeiculo />;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <h1 className="text-xl font-bold text-ink">Chamados</h1>
      <ChamadoCampoForm placa={ctx.veiculoAtual.placa} />
      <Suspense fallback={<CardCarregando />}>
        <MeusChamados api={obterCampoApi('pagina')} condutorId={ctx.condutorId} />
      </Suspense>
    </div>
  );
}
