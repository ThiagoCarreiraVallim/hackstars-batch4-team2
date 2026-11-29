'use client';

// Filtros do painel em searchParams, sobre o FiltroBar recolhido de @frota/ui (protótipo v14):
// empresa em chips, unidade e setor em selects, período por atalho ou de/até.
import {
  Badge,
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
import { rotuloFilial, type EscopoPainel, type FiltrosPainel } from '@/lib/painel/filtros';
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
  opcoes,
  filtros,
  periodo,
  atalhos,
  meses,
  escopo,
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

  function alternarEmpresa(id: string | null) {
    const atual = new Set(filtros.empresa);
    if (id === null) atual.clear();
    else if (atual.has(id)) atual.delete(id);
    else atual.add(id);
    const lista = [...atual];
    const filial = opcoes.filiais.find((f) => f.id === filtros.filialId);
    const manterFilial =
      filial && (!lista.length || (filial.empresaId && lista.includes(filial.empresaId)));
    ir({ empresa: lista.join(','), filial_id: manterFilial ? filtros.filialId : undefined });
  }

  const filiais = opcoes.filiais.filter(
    (f) => !filtros.empresa.length || (f.empresaId && filtros.empresa.includes(f.empresaId)),
  );

  return (
    <FiltroBar
      comPeriodo={false}
      recolhido={{
        resumo,
        ativos,
        dica: periodo.incluiMesAtual ? 'mês atual parcial' : undefined,
        abertoInicial,
      }}
      filtros={
        escopo.travado
          ? []
          : [
              {
                chave: 'filial_id',
                rotulo: 'Unidade',
                valor: filtros.filialId,
                opcoes: filiais.map((f) => ({ valor: f.id, rotulo: rotuloFilial(f) })),
              },
              {
                chave: 'departamento',
                rotulo: 'Setor',
                valor: filtros.departamento,
                opcoes: opcoes.departamentos.map((d) => ({ valor: d.id, rotulo: d.nome })),
                rotuloTodos: 'Todos',
              },
            ]
      }
      onFiltroChange={(chave, valor) => ir({ [chave]: valor })}
    >
      {escopo.travado ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted-foreground">Seu recorte</span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="h-11 rounded-full px-4">
              Unidade: a sua
            </Badge>
            <Badge variant="outline" className="h-11 rounded-full px-4">
              Setor: o seu
            </Badge>
            <span className="text-sm text-muted-foreground">Você vê só a sua filial.</span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5" role="group" aria-label="Empresa">
          <span className="text-xs font-medium text-muted-foreground">Empresa</span>
          <div className="flex flex-wrap gap-1.5">
            <Chip ativo={!filtros.empresa.length} onClick={() => alternarEmpresa(null)}>
              Todas
            </Chip>
            {opcoes.empresas.map((e) => (
              <Chip
                key={e.id}
                ativo={filtros.empresa.includes(e.id)}
                onClick={() => alternarEmpresa(e.id)}
              >
                {e.nome}
              </Chip>
            ))}
          </div>
        </div>
      )}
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
