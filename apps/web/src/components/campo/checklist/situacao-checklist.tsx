// Tela de entrada do checklist por situação da semana (C2): card neutro/atenção/ok e as telas
// cheias "Veículo bloqueado" (vermelha) e "Checklist em aprovação" (âmbar) do protótipo (opBloq).
import { Badge, Card, CardContent, EstadoVazio, cn } from '@frota/ui';
import type { ReactNode } from 'react';
import {
  TITULO_RECUSA,
  recusaPendente,
  textoSituacao,
  type SituacaoSemana,
} from '@/lib/campo/checklist/semana';

export interface SituacaoChecklistProps {
  situacao: SituacaoSemana;
  agora: Date;
  /** condutor logado (Badge "você" em "Quem pode liberar"). */
  condutorId: string | null;
  /** Botão de ação (o fluxo é client). */
  acao?: ReactNode;
}

const VARIANTE = {
  pendente: 'info',
  vence_24h: 'atencao',
  bloqueado: 'critico',
  em_aprovacao: 'atencao',
  entregue: 'ok',
} as const;

function QuemPodeLiberar({ situacao, condutorId }: Omit<SituacaoChecklistProps, 'agora' | 'acao'>) {
  if (!situacao.usuarios.length) return null;
  return (
    <Card>
      <CardContent className="flex flex-col gap-2">
        <h2 className="font-semibold text-ink">Quem pode liberar</h2>
        <p className="text-sm text-muted-foreground">
          O checklist é do veículo. Qualquer pessoa que usa o {situacao.placa} pode fazer e liberar
          para todos.
        </p>
        <ul className="flex flex-col gap-1 text-sm">
          {situacao.usuarios.map((u) => (
            <li key={u.pessoaId} className="flex items-center gap-2">
              {u.nome}
              {u.pessoaId === condutorId && <Badge variant="info">você</Badge>}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function SituacaoChecklist({ situacao, agora, condutorId, acao }: SituacaoChecklistProps) {
  const t = textoSituacao(situacao, agora);
  const recusa = recusaPendente(situacao);
  const aviso = recusa ? (
    <section
      role="alert"
      data-recusa
      className="flex flex-col gap-1 rounded-xl border border-critico bg-critico-suave p-4"
    >
      <p className="font-semibold text-critico">{TITULO_RECUSA}</p>
      <p className="text-sm text-ink">Motivo: {recusa.motivo}</p>
      <p className="text-sm text-muted-foreground">
        A gestão recusou o último checklist do {situacao.placa}. Faça um novo abaixo.
      </p>
    </section>
  ) : null;
  const cheia = situacao.status === 'bloqueado' || situacao.status === 'em_aprovacao';
  if (cheia) {
    const vermelha = situacao.status === 'bloqueado';
    return (
      <div className="flex flex-col gap-3">
        {aviso}
        <section
          role="alert"
          data-status={situacao.status}
          className={cn(
            'flex flex-col gap-3 rounded-2xl border-2 p-5',
            vermelha ? 'border-critico bg-critico-suave' : 'border-atencao bg-atencao-suave',
          )}
        >
          <Badge variant={VARIANTE[situacao.status]}>{t.badge}</Badge>
          <p className="text-[28px] leading-tight font-bold tracking-wide text-ink tabular-nums">
            {situacao.placa}
          </p>
          {situacao.modelo && <p className="text-sm text-muted-foreground">{situacao.modelo}</p>}
          <p className="text-sm text-ink">{t.texto}</p>
          {t.extra && <p className="text-sm text-muted-foreground">{t.extra}</p>}
          {acao}
        </section>
        <QuemPodeLiberar situacao={situacao} condutorId={condutorId} />
        <p className="text-center text-xs text-muted-foreground">
          Emergência? Fale com o gestor da sua filial.
        </p>
      </div>
    );
  }
  const card = (
    <Card
      data-status={situacao.status}
      className={cn(
        situacao.status === 'vence_24h' && 'border-atencao',
        situacao.status === 'entregue' && 'border-ok',
      )}
    >
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-ink tabular-nums">{situacao.placa}</span>
          <Badge variant={VARIANTE[situacao.status]}>{t.badge}</Badge>
        </div>
        <p className="text-sm text-muted-foreground">{t.texto}</p>
        {acao}
      </CardContent>
    </Card>
  );
  if (!aviso) return card;
  return (
    <div className="flex flex-col gap-3">
      {aviso}
      {card}
    </div>
  );
}

const ESTADOS = {
  sem_veiculo: 'Você não tem veículo vinculado ao seu cadastro. Fale com o gestor da sua filial.',
  sem_modelo: 'Não há modelo de checklist ativo. Fale com a gestão de frota.',
  sem_permissao: 'Seu perfil não pode fazer checklist.',
  erro: 'Não foi possível falar com o servidor. Tente de novo.',
} as const;

/** Estados da tela sem fluxo: sem veículo, sem modelo, 403 e erro de rede/API. */
export function TelaChecklistEstado({ tipo }: { tipo: keyof typeof ESTADOS }) {
  if (tipo === 'erro') {
    return (
      <div
        role="alert"
        className="flex flex-col gap-2 rounded-xl border border-critico bg-critico-suave p-4 text-sm text-critico"
      >
        <p>{ESTADOS.erro}</p>
        <a
          href="/campo/checklist"
          className="inline-flex h-11 items-center justify-center rounded-md border bg-card font-medium text-ink"
        >
          Tentar de novo
        </a>
      </div>
    );
  }
  return <EstadoVazio titulo={ESTADOS[tipo]} />;
}
