// Cartão do kanban: protocolo, selo de prazo, categoria e placa, descrição, autor e canal,
// responsável, evidências e as ações da coluna.
import { Badge, Card, CardContent } from '@frota/ui';
import type { Chamado } from '@/lib/chamados-api/api';
import { ROTULO_CANAL, nomeDaCategoria, nomeDoAutor, seloPrazo } from '@/lib/chamados-api/kanban';
import { formatarPlaca } from '@/lib/formatar';
import { AcoesChamado } from './acoes-chamado';
import { ModalEvidencias } from './modal-evidencias';

export interface CartaoChamadoProps {
  chamado: Chamado;
  agora: Date;
  podeReabrir: boolean;
}

export function CartaoChamado({ chamado: c, agora, podeReabrir }: CartaoChamadoProps) {
  const selo = seloPrazo(c, agora);
  const categoria = nomeDaCategoria(c);
  const placa = c.placa ? formatarPlaca(c.placa) : 'sem veículo';
  const autor = nomeDoAutor(c);
  const canal = ROTULO_CANAL[c.canal];
  return (
    <Card className="gap-3 py-4" aria-label={`Chamado ${c.protocolo}`}>
      <CardContent className="flex flex-col gap-2 px-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-mono text-xs font-semibold text-ink">{c.protocolo}</span>
          <Badge variant={selo.variante}>{selo.texto}</Badge>
        </div>
        <p className="text-ink">
          {categoria} · <strong>{placa}</strong>
        </p>
        <p className="line-clamp-3 text-foreground">{c.descricao}</p>
        <p className="text-xs text-muted-foreground">
          Por {autor} · {canal} · Responsável: {c.responsavel ?? 'a definir'}
        </p>
        <div className="flex items-center">
          <ModalEvidencias
            chamado={c}
            resumo={`${categoria} · ${placa} · aberto por ${autor} (${canal})`}
          />
        </div>
        <AcoesChamado
          id={c.id}
          protocolo={c.protocolo}
          etapa={c.etapa}
          responsavel={c.responsavel}
          podeReabrir={podeReabrir}
        />
      </CardContent>
    </Card>
  );
}
