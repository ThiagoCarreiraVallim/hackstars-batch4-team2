import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CardCadastro } from '@/components/campo/card-cadastro';
import { EstadoContexto } from '@/components/campo/estado-contexto';
import { CardCarregando, ErroCard } from '@/components/campo/estados';
import { obterCampoApi } from '@/lib/campo/api';
import { carregarCadastro } from '@/lib/campo/cadastro';
import { carregar } from '@/lib/campo/carga';
import { contextoDaPagina, type ContextoOk } from '@/lib/campo/contexto';

export const metadata: Metadata = { title: 'Meu cadastro' };
export const dynamic = 'force-dynamic';

async function Cadastro({ ctx }: { ctx: ContextoOk }) {
  const r = await carregar(() => carregarCadastro(obterCampoApi('pagina'), ctx, new Date()));
  if (!r.ok) return <ErroCard secao="seu cadastro" proibido={r.proibido} />;
  return <CardCadastro cadastro={r.dado} />;
}

export default async function CadastroCampoPage() {
  const ctx = await contextoDaPagina(true);
  if (ctx.tipo !== 'ok') return <EstadoContexto ctx={ctx} />;
  return (
    <>
      <h1 className="text-xl font-bold text-ink">Meu cadastro</h1>
      <Suspense fallback={<CardCarregando linhas={6} />}>
        <Cadastro ctx={ctx} />
      </Suspense>
    </>
  );
}
