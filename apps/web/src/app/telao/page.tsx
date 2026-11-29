import type { Metadata } from 'next';
import Link from 'next/link';
import { AtualizarSozinho } from '@/components/telao/atualizar-sozinho';
import { PainelTelaoView } from '@/components/telao/painel-telao';
import { obterIndicadoresApi } from '@/lib/metas/cliente';
import { exigirEscopo } from '@/lib/permissao';
import { INTERVALO_TELAO_S, carregarTelao } from '@/lib/telao';

export const metadata: Metadata = { title: 'Telão da operação' };
export const dynamic = 'force-dynamic';

export default async function TelaoPage() {
  const { permitido } = await exigirEscopo('painel:ler');
  if (!permitido)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-ink p-8 text-white">
        <h1 className="text-3xl font-extrabold">Sem permissão</h1>
        <p className="text-xl text-white/80">Seu perfil não vê os indicadores do telão.</p>
        <Link href="/" className="flex min-h-11 items-center rounded-xl bg-primary px-4 font-bold">
          Voltar
        </Link>
      </main>
    );

  const dados = await carregarTelao(obterIndicadoresApi('pagina'), new Date());

  return (
    <main className="flex min-h-dvh flex-col gap-7 bg-ink px-14 py-10 text-white">
      <AtualizarSozinho segundos={INTERVALO_TELAO_S} />
      <header className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-wrap items-baseline gap-4">
          <h1 className="text-[32px] font-extrabold">Frota 360 · telão da operação</h1>
          <span className="text-xl text-white/80">
            atualiza sozinho a cada {INTERVALO_TELAO_S / 60} min
          </span>
        </div>
        <Link
          href="/painel"
          className="flex min-h-11 items-center rounded-xl bg-primary px-4 text-[15px] font-bold"
        >
          Sair do telão
        </Link>
      </header>
      <PainelTelaoView dados={dados} />
    </main>
  );
}
