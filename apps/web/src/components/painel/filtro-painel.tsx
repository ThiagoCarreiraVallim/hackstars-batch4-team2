'use client';

// Filtros do painel em searchParams, sobre o FiltroBar recolhido de @frota/ui (protótipo v14).
// Empresa, unidade e setor ficam no filtro global do topo (components/shell/filtro-global); aqui
// fica só o que é da tela: o período, por atalho ou de/até.
import {
  Button,
  FILTRO_TODOS,
  FiltroBar,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  cn,
} from '@frota/ui';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { OpcoesIndicadores } from '@/lib/indicadores/api';
import type { EscopoPainel, FiltrosPainel } from '@/lib/painel/filtros';
import { rotuloMesLongo, type Atalho, type Periodo } from '@/lib/painel/periodo';

export interface FiltroPainelProps {
  opcoes: OpcoesIndicadores;
  filtros: FiltrosPainel;
  periodo: Periodo;
  atalhos: Atalho[];
  /** Meses para os selects de/até (do mais novo para o mais antigo). */
  meses: string[];
  escopo: EscopoPainel;
  resumo: string;
  ativos: number;
  /** Painel aberto já no primeiro render (testes). */
  abertoInicial?: boolean;
}

export function FiltroPainel({
  periodo,
  atalhos,
  meses,
  resumo,
  ativos,
  abertoInicial,
}: FiltroPainelProps) {
  const router = useRouter();
  const caminho = usePathname();
  const busca = useSearchParams();

  function ir(mudancas: Record<string, string | undefined>) {
    const q = new URLSearchParams(busca?.toString() ?? '');
    for (const [k, v] of Object.entries(mudancas)) {
      if (v && v !== FILTRO_TODOS) q.set(k, v);
      else q.delete(k);
    }
    const s = q.toString();
    router.push(s ? `${caminho}?${s}` : caminho, { scroll: false });
  }

  return (
    <FiltroBar
      comPeriodo={false}
      recolhido={{
        resumo,
        ativos,
        dica: periodo.incluiMesAtual ? 'mês atual parcial' : undefined,
        abertoInicial,
      }}
    >
      <div className="flex flex-col gap-1.5" role="group" aria-label="Período">
        <span className="text-xs font-medium text-muted-foreground">Período</span>
        <div className="flex flex-wrap items-end gap-1.5">
          {atalhos.map((a) => (
            <Chip
              key={a.id}
              ativo={periodo.atalho === a.id}
              onClick={() => ir({ de: a.de, ate: a.ate })}
            >
              {a.rotulo}
            </Chip>
          ))}
          <MesSelect
            id="filtro-de"
            rotulo="De"
            valor={periodo.de}
            meses={meses}
            onChange={(de) => ir({ de, ate: de > periodo.ate ? de : periodo.ate })}
          />
          <MesSelect
            id="filtro-ate"
            rotulo="Até"
            valor={periodo.ate}
            meses={meses}
            onChange={(ate) => ir({ ate, de: ate < periodo.de ? ate : periodo.de })}
          />
        </div>
      </div>
    </FiltroBar>
  );
}

function Chip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={ativo ? 'default' : 'outline'}
      aria-pressed={ativo}
      onClick={onClick}
      className={cn('rounded-full px-4')}
    >
      {children}
    </Button>
  );
}

function MesSelect({
  id,
  rotulo,
  valor,
  meses,
  onChange,
}: {
  id: string;
  rotulo: string;
  valor: string;
  meses: string[];
  onChange: (mes: string) => void;
}) {
  const opcoes = meses.includes(valor) ? meses : [valor, ...meses];
  return (
    <div className="flex min-w-36 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {rotulo}
      </Label>
      <Select value={valor} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-11 w-full data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          {opcoes.map((m) => (
            <SelectItem key={m} value={m}>
              {rotuloMesLongo(m)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
