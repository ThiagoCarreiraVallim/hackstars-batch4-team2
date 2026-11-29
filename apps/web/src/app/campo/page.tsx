import { buttonVariants, cn } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { AvisoChecklist } from '@/components/campo/aviso-checklist';
import { CardCota } from '@/components/campo/card-cota';
import { CardCrlv } from '@/components/campo/card-crlv';
import { CardManutencao, CardUltimosChecklists } from '@/components/campo/card-manutencao';
import { CardVeiculo } from '@/components/campo/card-veiculo';
import { EstadoContexto, SemVeiculo } from '@/components/campo/estado-contexto';
import { CardCarregando, ErroCard } from '@/components/campo/estados';
import { TarefasEmprestimo } from '@/components/campo/tarefas-emprestimo';
import { obterCampoApi } from '@/lib/campo/api';
import { carregar } from '@/lib/campo/carga';
import { contextoDaPagina, type VeiculoDoContexto } from '@/lib/campo/contexto';
import { carregarCota } from '@/lib/campo/cota';
import { carregarCrlv } from '@/lib/campo/crlv';
import { carregarManutencao } from '@/lib/campo/manutencao';

export const metadata: Metadata = { title: 'Início do condutor' };
export const dynamic = 'force-dynamic';

type Props = { veiculo: VeiculoDoContexto; condutorId: string; agora: Date };

async function Cota({ veiculo, condutorId, agora }: Props) {
  const r = await carregar(() =>
    carregarCota(obterCampoApi('pagina'), { veiculoId: veiculo.id, condutorId, agora }),
  );
  if (!r.ok) return <ErroCard secao="a cota do mês" proibido={r.proibido} />;
  return <CardCota cota={r.dado} agora={agora} />;
}

async function Crlv({ veiculo, agora }: Props) {
  const r = await carregar(() => carregarCrlv(obterCampoApi('pagina'), veiculo, agora));
  if (!r.ok) return <ErroCard secao="o CRLV" proibido={r.proibido} />;
  return <CardCrlv crlv={r.dado} />;
}

async function Manutencao({ veiculo, agora }: Props) {
  const r = await carregar(() =>
    carregarManutencao(obterCampoApi('pagina'), {
      veiculoId: veiculo.id,
      kmAtual: veiculo.kmAtual,
      agora,
    }),
  );
  if (!r.ok) return <ErroCard secao="a previsão de manutenção" proibido={r.proibido} />;
  return <CardManutencao manutencao={r.dado} />;
}

async function UltimosChecklists({ veiculo }: Props) {
  const r = await carregar(() => obterCampoApi('pagina').checklists(veiculo.id, 2));
  if (!r.ok) return <ErroCard secao="os últimos checklists" proibido={r.proibido} />;
  return <CardUltimosChecklists checklists={r.dado} />;
}

export default async function CampoPage() {
  const ctx = await contextoDaPagina();
  if (ctx.tipo !== 'ok') return <EstadoContexto ctx={ctx} />;
  const veiculo = ctx.veiculoAtual;
  if (!veiculo) return <SemVeiculo />;
  const agora = new Date();
  const props = { veiculo, condutorId: ctx.condutorId, agora };

  return (
    <>
      <h1 className="sr-only">Início</h1>
      <TarefasEmprestimo />
      {ctx.situacaoChecklist ? (
        <AvisoChecklist situacao={ctx.situacaoChecklist} veiculoId={veiculo.id} agora={agora} />
      ) : (
        <ErroCard secao="a situação do checklist" />
      )}
      <CardVeiculo veiculo={veiculo} />
      <Suspense fallback={<CardCarregando linhas={5} />}>
        <Cota {...props} />
      </Suspense>
      <Suspense fallback={<CardCarregando />}>
        <Crlv {...props} />
      </Suspense>
      <Suspense fallback={<CardCarregando linhas={2} />}>
        <Manutencao {...props} />
      </Suspense>
      <Suspense fallback={<CardCarregando linhas={2} />}>
        <UltimosChecklists {...props} />
      </Suspense>
      <Link href="/campo/cadastro" className={cn(buttonVariants({ variant: 'ghost' }), 'w-full')}>
        Meu cadastro e documentos
      </Link>
    </>
  );
}
