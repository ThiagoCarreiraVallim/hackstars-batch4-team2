import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { FluxoChecklist } from '@/components/campo/checklist/fluxo-checklist';
import { TelaChecklistEstado } from '@/components/campo/checklist/situacao-checklist';
import { obterChecklistApi } from '@/lib/campo/checklist/api';
import { COOKIE_VEICULO, carregarTela } from '@/lib/campo/checklist/tela';
import { obterSessao } from '@/lib/sessao';

export const metadata: Metadata = { title: 'Checklist' };
export const dynamic = 'force-dynamic';

export default async function ChecklistPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [busca, jar, sessao] = await Promise.all([searchParams, cookies(), obterSessao()]);
  const agora = new Date();
  const tela = await carregarTela({
    sessao,
    api: obterChecklistApi('pagina'),
    veiculoUrl: busca.veiculo_id,
    veiculoCookie: jar.get(COOKIE_VEICULO)?.value,
    agora,
  });
  if (tela.tipo !== 'ok') return <TelaChecklistEstado tipo={tela.tipo} />;
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Checklist · {tela.veiculo.placa}</h1>
      <FluxoChecklist
        veiculo={tela.veiculo}
        modelo={tela.modelo}
        situacao={tela.situacao}
        agora={agora}
        condutorId={tela.condutorId}
      />
    </>
  );
}
