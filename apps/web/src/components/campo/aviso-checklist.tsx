// Aviso do checklist no Início (chkAviso, protótipo v14): caixa com borda esquerda colorida,
// ícone, título e texto pelos 5 estados do C2, prazo restante, quem pode fazer e o quadro
// fixo do prazo semanal.
import { Card, CardContent, buttonVariants, cn } from '@frota/ui';
import Link from 'next/link';
import type { SemanaCampo } from '@/lib/campo/api';
import {
  AVISO_CHECKLIST,
  PRAZO_SEMANAL,
  textoCondutoresDoVeiculo,
  textoFalta,
} from '@/lib/campo/situacao';
import { formatarDataHora } from '@/lib/formatar';

export function AvisoChecklist({
  situacao,
  veiculoId,
  agora,
}: {
  situacao: SemanaCampo;
  veiculoId: string;
  agora: Date;
}) {
  const aviso = AVISO_CHECKLIST[situacao.status];
  const emDia = situacao.status === 'entregue';
  const falta = textoFalta(situacao.prazo, agora);
  const condutores = textoCondutoresDoVeiculo(situacao.usuarios);

  return (
    <Card className="gap-3 py-4">
      <CardContent className="flex flex-col gap-3 px-4">
        <div
          role={situacao.status === 'bloqueado' ? 'alert' : 'status'}
          className={cn('flex gap-3 rounded-lg border border-l-4 bg-card p-3', aviso.cor)}
        >
          <span aria-hidden="true" className="text-2xl leading-none">
            {aviso.icone}
          </span>
          <div className="flex min-w-0 flex-col gap-1">
            <strong data-titulo className="text-base">
              {aviso.titulo}
            </strong>
            <p className="text-sm text-foreground">{aviso.texto}</p>
          </div>
        </div>

        {!emDia && (
          <>
            <p className="text-sm">
              {falta ? (
                <>
                  Faltam <strong className="tabular-nums">{falta}</strong> para o prazo.
                </>
              ) : (
                <>
                  O prazo venceu em{' '}
                  <strong className="tabular-nums">{formatarDataHora(situacao.prazo)}</strong>.
                </>
              )}
            </p>
            <Link
              href={`/campo/checklist?veiculo_id=${encodeURIComponent(veiculoId)}`}
              className={cn(buttonVariants(), 'w-full')}
            >
              Fazer checklist agora
            </Link>
          </>
        )}

        {condutores && <p className="text-sm text-muted-foreground">{condutores}</p>}

        <div className="flex flex-col gap-1 rounded-lg bg-muted p-3 text-sm">
          <p>
            <span aria-hidden="true">🗓 </span>
            <strong>{PRAZO_SEMANAL.titulo}</strong> {PRAZO_SEMANAL.texto}
          </p>
          <p className="text-xs text-muted-foreground">{PRAZO_SEMANAL.nota}</p>
        </div>
      </CardContent>
    </Card>
  );
}
