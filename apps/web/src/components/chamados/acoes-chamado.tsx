'use client';

// Ações do cartão do kanban: Tratar (com responsável), Resolver, trocar responsável e Reabrir.
// Chamam as Server Actions (que conferem a permissão) e mostram o resultado num toast.
import { RESPONSAVEIS_CHAMADO, type EtapaChamado } from '@frota/domain';
import {
  Button,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  toast,
} from '@frota/ui';
import { useState, useTransition } from 'react';
import {
  reabrirChamado,
  resolverChamado,
  tratarChamado,
  trocarResponsavel,
  type ResultadoAcaoChamado,
} from '@/lib/acoes-chamados';

export interface AcoesChamadoProps {
  id: string;
  protocolo: string;
  etapa: EtapaChamado;
  responsavel: string | null;
  podeReabrir: boolean;
}

const RESPONSAVEIS = new Set<string>(RESPONSAVEIS_CHAMADO);

function avisar(resultado: ResultadoAcaoChamado, sucesso: string) {
  if (resultado.ok) toast.success(sucesso);
  else toast.error(resultado.erro);
}

export function AcoesChamado({
  id,
  protocolo,
  etapa,
  responsavel,
  podeReabrir,
}: AcoesChamadoProps) {
  const [pendente, iniciar] = useTransition();
  const [escolhido, setEscolhido] = useState(
    responsavel && RESPONSAVEIS.has(responsavel) ? responsavel : '',
  );

  const executar = (acao: () => Promise<ResultadoAcaoChamado>, sucesso: string) =>
    iniciar(async () => {
      try {
        avisar(await acao(), sucesso);
      } catch {
        toast.error('Não foi possível salvar. Tente de novo.');
      }
    });

  const seletor = (aoMudar?: (valor: string) => void) => (
    <Select
      value={escolhido || undefined}
      onValueChange={(v) => {
        setEscolhido(v);
        aoMudar?.(v);
      }}
      disabled={pendente}
    >
      <SelectTrigger
        aria-label={`Responsável pelo ${protocolo}`}
        className="h-11 w-full min-w-0 flex-1 data-[size=default]:h-11"
      >
        <SelectValue placeholder="Responsável" />
      </SelectTrigger>
      <SelectContent>
        {RESPONSAVEIS_CHAMADO.map((r) => (
          <SelectItem key={r} value={r}>
            {r}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (etapa === 'novo') {
    return (
      <div className="flex flex-wrap gap-2">
        {seletor()}
        <Button
          type="button"
          disabled={pendente}
          onClick={() =>
            escolhido
              ? executar(() => tratarChamado(id, escolhido), `${protocolo} em tratamento.`)
              : toast.error('Escolha o responsável antes de tratar.')
          }
        >
          Tratar
        </Button>
      </div>
    );
  }

  if (etapa === 'em_tratamento') {
    return (
      <div className="flex flex-wrap gap-2">
        {seletor((v) =>
          executar(() => trocarResponsavel(id, v), `Responsável do ${protocolo}: ${v}.`),
        )}
        <Button
          type="button"
          disabled={pendente}
          onClick={() => executar(() => resolverChamado(id), `${protocolo} resolvido.`)}
        >
          Resolver
        </Button>
      </div>
    );
  }

  if (etapa === 'resolvido' && podeReabrir) {
    return (
      <Button
        type="button"
        variant="outline"
        disabled={pendente}
        onClick={() => executar(() => reabrirChamado(id), `${protocolo} reaberto.`)}
      >
        Reabrir
      </Button>
    );
  }

  return null;
}
