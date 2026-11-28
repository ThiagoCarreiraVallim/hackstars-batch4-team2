import { Card, StatusBadge, buttonClassName, cx } from '@frota/ui';
import type { Metadata } from 'next';
import Link from 'next/link';
import { obterPassagem } from '@/lib/dados';
import { formatarKm } from '@/lib/formatar';

export const metadata: Metadata = { title: 'Passagem do veículo' };

export default async function PassagemPage({
  searchParams,
}: {
  searchParams: Promise<{ etapa?: string }>;
}) {
  const { etapa: e } = await searchParams;
  const p = await obterPassagem();
  const etapa = e === 'feito' ? 'feito' : (p.etapas.find((x) => x.id === e)?.id ?? 'assinaturas');
  const idx = p.etapas.findIndex((x) => x.id === etapa);
  const proxima = p.etapas[idx + 1]?.id ?? 'feito';

  return (
    <>
      <h1 className="text-xl font-bold text-ink">Passagem · {p.placa}</h1>
      <nav aria-label="Etapas da passagem" className="grid grid-cols-4 gap-1">
        {p.etapas.map((x, i) => (
          <Link
            key={x.id}
            href={`/campo/passagem?etapa=${x.id}`}
            aria-current={x.id === etapa ? 'step' : undefined}
            className={cx(
              'flex min-h-11 flex-col items-center justify-center rounded-lg text-xs font-semibold',
              x.id === etapa
                ? 'bg-primary text-white'
                : i < idx || etapa === 'feito'
                  ? 'bg-sucesso-suave text-sucesso'
                  : 'bg-white text-muted',
            )}
          >
            {x.rotulo}
          </Link>
        ))}
      </nav>

      {etapa === 'quem' && (
        <Card className="flex flex-col gap-3 p-4">
          <p className="text-sm">
            <span className="text-muted">Entrega:</span> <strong>{p.entrega.nome}</strong> · CNH{' '}
            {p.entrega.cnh}
          </p>
          <p className="text-sm">
            <span className="text-muted">Recebe:</span> <strong>{p.recebe.nome}</strong> · CNH{' '}
            {p.recebe.cnh}
          </p>
          <StatusBadge tom={p.recebe.cnhValida ? 'sucesso' : 'critico'}>
            {p.recebe.cnhValida ? 'CNH válida' : 'CNH vencida: não pode receber'}
          </StatusBadge>
        </Card>
      )}
      {etapa === 'fotos' && (
        <Card className="grid grid-cols-2 gap-2 p-4">
          {['Frente', 'Traseira', 'Lateral esquerda', 'Lateral direita'].map((f) => (
            <div
              key={f}
              className="flex aspect-[4/3] items-center justify-center rounded-lg bg-background text-xs text-muted"
            >
              ✓ {f}
            </div>
          ))}
        </Card>
      )}
      {etapa === 'estado' && (
        <Card className="flex flex-col gap-2 p-4 text-sm">
          <p>
            Km: <strong>{formatarKm(p.km)}</strong>
          </p>
          <p>
            Combustível: <strong>{p.combustivel}</strong>
          </p>
          <p>
            Dano novo: <strong>nenhum</strong>
          </p>
          <p className="text-xs text-muted">Dano visto na passagem fica com o período anterior.</p>
        </Card>
      )}
      {etapa === 'assinaturas' && (
        <Card className="flex flex-col gap-3 p-4">
          {[p.entrega, p.recebe].map((pessoa, i) => (
            <div key={pessoa.nome} className="flex flex-col gap-1">
              <span className="text-sm font-semibold">
                {i === 0 ? 'Quem entrega' : 'Quem recebe'}: {pessoa.nome}
              </span>
              <div
                aria-label={`Área de assinatura de ${pessoa.nome}`}
                className="flex h-24 items-end rounded-lg border border-dashed border-border bg-background p-2 text-xs text-muted"
              >
                {i === 0 ? '✓ assinado às 07:30' : 'assine aqui com o dedo'}
              </div>
            </div>
          ))}
        </Card>
      )}
      {etapa === 'feito' ? (
        <Card className="flex flex-col gap-2 p-4" role="status">
          <StatusBadge tom="sucesso">Passagem registrada</StatusBadge>
          <p className="text-sm">
            O período de posse de {p.entrega.nome} foi fechado e o de {p.recebe.nome} começou agora.
          </p>
          <Link href="/campo" className={buttonClassName('primary', 'w-full')}>
            Voltar ao início
          </Link>
        </Card>
      ) : (
        <Link
          href={`/campo/passagem?etapa=${proxima}`}
          className={buttonClassName('accent', 'min-h-14 w-full text-base')}
        >
          {proxima === 'feito' ? 'Concluir passagem' : 'Continuar'}
        </Link>
      )}
    </>
  );
}
