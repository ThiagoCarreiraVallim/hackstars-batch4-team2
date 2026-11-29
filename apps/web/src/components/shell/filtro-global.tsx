'use client';

// Filtro global de empresa, unidade e setor no topo da gestão: botão com o resumo da seleção e
// popover em cascata (sheet em tela cheia no celular). A escolha vai para a URL (as telas, Server
// Components, buscam de novo) e para o cookie, que restaura a seleção na próxima visita.
import {
  Button,
  FILTRO_TODOS,
  Label,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  cn,
  useIsMobile,
} from '@frota/ui';
import { Building2Icon, ChevronDownIcon, LockIcon } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from 'react';
import {
  alternarEmpresa,
  camposFiltrados,
  filtroDaSessao,
  resumoFiltroGlobal,
  rotuloUnidade,
  unidadeTravada,
  unidadesDasEmpresas,
  type OpcoesFiltroGlobal,
} from '@/lib/filtro-global/cascata';
import {
  FILTRO_GLOBAL_VAZIO,
  cookieFiltroGlobal,
  lerFiltroGlobal,
  trocarFiltroGlobal,
  type FiltroGlobal,
} from '@/lib/filtro-global/estado';
import { filtroParaSincronizar } from '@/lib/filtro-global/rotas';

export interface FiltroGlobalProps {
  opcoes: OpcoesFiltroGlobal;
}

export function FiltroGlobalTopo({ opcoes }: FiltroGlobalProps) {
  const router = useRouter();
  const caminho = usePathname() ?? '/';
  const query = useSearchParams()?.toString() ?? '';
  const filtro = filtroDaSessao(lerFiltroGlobal(new URLSearchParams(query)), opcoes);
  const resumo = resumoFiltroGlobal(filtro, opcoes);
  const celular = useIsMobile();
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<FiltroGlobal>(filtro);

  // Navegou numa tela que filtra (menu, drill, chip): o cookie acompanha a URL.
  useEffect(() => {
    const daUrl = filtroParaSincronizar(caminho, query);
    if (daUrl) document.cookie = cookieFiltroGlobal(daUrl);
  }, [caminho, query]);

  const abrir = (v: boolean) => {
    if (v) setRascunho(filtro);
    setAberto(v);
  };

  const aplicar = (f: FiltroGlobal) => {
    const final = filtroDaSessao(f, opcoes);
    document.cookie = cookieFiltroGlobal(final);
    const q = trocarFiltroGlobal(query, final);
    setAberto(false);
    router.push(q ? `${caminho}?${q}` : caminho, { scroll: false });
  };

  const painel = (
    <PainelFiltroGlobal
      opcoes={opcoes}
      valor={rascunho}
      onChange={setRascunho}
      onAplicar={() => aplicar(rascunho)}
      onLimpar={() => aplicar(FILTRO_GLOBAL_VAZIO)}
    />
  );
  const gatilho = (
    <BotaoFiltroGlobal resumo={resumo} travado={opcoes.travado} ativos={camposFiltrados(filtro)} />
  );

  if (celular) {
    return (
      <Sheet open={aberto} onOpenChange={abrir}>
        <SheetTrigger asChild>{gatilho}</SheetTrigger>
        <SheetContent side="bottom" className="h-dvh gap-0 overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Empresa, unidade e setor</SheetTitle>
            <SheetDescription>Vale para todas as telas da gestão.</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-6">{painel}</div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <Popover open={aberto} onOpenChange={abrir}>
      <PopoverTrigger asChild>{gatilho}</PopoverTrigger>
      <PopoverContent align="end" className="w-[24rem] rounded-xl p-4">
        <p className="mb-3 text-sm font-semibold text-ink">Empresa, unidade e setor</p>
        {painel}
      </PopoverContent>
    </Popover>
  );
}

export function BotaoFiltroGlobal({
  resumo,
  travado,
  ativos,
  ...props
}: {
  resumo: string;
  travado: boolean;
  ativos: number;
} & ComponentProps<'button'>) {
  return (
    <Button
      type="button"
      variant="outline"
      aria-label={`Empresa, unidade e setor: ${resumo}`}
      className={cn(
        'h-11 max-w-44 gap-1.5 rounded-lg px-3 md:h-9 md:max-w-80',
        ativos > 0 && 'border-primary/40 bg-primary/5',
      )}
      {...props}
    >
      {travado ? (
        <LockIcon aria-hidden="true" className="text-muted-foreground" />
      ) : (
        <Building2Icon aria-hidden="true" className="text-muted-foreground" />
      )}
      <span className="truncate font-semibold text-ink">{resumo}</span>
      <ChevronDownIcon aria-hidden="true" className="text-muted-foreground" />
    </Button>
  );
}

export interface PainelFiltroGlobalProps {
  opcoes: OpcoesFiltroGlobal;
  valor: FiltroGlobal;
  onChange: (f: FiltroGlobal) => void;
  onAplicar: () => void;
  onLimpar: () => void;
}

/** Itens do select de unidade: "Todas" e as unidades das empresas escolhidas, com código. */
export function itensUnidade(opcoes: OpcoesFiltroGlobal, f: FiltroGlobal) {
  return [
    {
      valor: FILTRO_TODOS,
      rotulo: f.empresas.length ? 'Todas as unidades da seleção' : 'Todas',
    },
    ...unidadesDasEmpresas(opcoes.unidades, f.empresas).map((u) => ({
      valor: u.id,
      rotulo: rotuloUnidade(u),
    })),
  ];
}

/** Itens do select de setor (para o gestor, só os dele). */
export function itensSetor(opcoes: OpcoesFiltroGlobal) {
  return [
    { valor: FILTRO_TODOS, rotulo: opcoes.travado ? 'Todos os seus setores' : 'Todos' },
    ...opcoes.setores.map((s) => ({ valor: s.id, rotulo: s.nome })),
  ];
}

/** Campos do popover: chips de empresa, unidade (da empresa escolhida) e setor. */
export function PainelFiltroGlobal({
  opcoes,
  valor,
  onChange,
  onAplicar,
  onLimpar,
}: PainelFiltroGlobalProps) {
  const id = useId();
  const travada = unidadeTravada(opcoes);

  return (
    <div className="flex flex-col gap-4">
      {opcoes.travado ? (
        <div className="flex flex-col gap-1.5" role="group" aria-labelledby={`${id}-travada`}>
          <span id={`${id}-travada`} className="text-xs font-medium text-muted-foreground">
            Unidade
          </span>
          <p className="flex min-h-11 items-center gap-2 rounded-lg border border-dashed bg-muted/40 px-3 text-sm">
            <LockIcon aria-hidden="true" className="size-4 text-muted-foreground" />
            <span className="font-medium text-ink">
              {travada ? rotuloUnidade(travada) : 'Sua unidade'}
            </span>
            <span className="ml-auto text-xs text-muted-foreground">travada no seu acesso</span>
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-1.5" role="group" aria-label="Empresa">
            <span className="text-xs font-medium text-muted-foreground">Empresa</span>
            <div className="flex flex-wrap gap-1.5">
              <Chip
                ativo={!valor.empresas.length}
                onClick={() => onChange({ ...valor, empresas: [] })}
              >
                Todas
              </Chip>
              {opcoes.empresas.map((e) => (
                <Chip
                  key={e.id}
                  ativo={valor.empresas.includes(e.id)}
                  onClick={() => onChange(alternarEmpresa(valor, e.id, opcoes.unidades))}
                >
                  {e.nome}
                </Chip>
              ))}
            </div>
          </div>
          <Campo rotulo="Unidade" id={`${id}-unidade`}>
            <Select
              value={valor.filialId ?? FILTRO_TODOS}
              onValueChange={(v) =>
                onChange({ ...valor, filialId: v === FILTRO_TODOS ? undefined : v })
              }
            >
              <SelectTrigger id={`${id}-unidade`} className="h-11 w-full data-[size=default]:h-11">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-80 rounded-xl">
                {itensUnidade(opcoes, valor).map((u) => (
                  <SelectItem key={u.valor} value={u.valor}>
                    {u.rotulo}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Campo>
        </>
      )}
      <Campo rotulo="Setor" id={`${id}-setor`}>
        <Select
          value={valor.departamento ?? FILTRO_TODOS}
          onValueChange={(v) =>
            onChange({ ...valor, departamento: v === FILTRO_TODOS ? undefined : v })
          }
        >
          <SelectTrigger id={`${id}-setor`} className="h-11 w-full data-[size=default]:h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent className="max-h-80 rounded-xl">
            {itensSetor(opcoes).map((s) => (
              <SelectItem key={s.valor} value={s.valor}>
                {s.rotulo}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Campo>
      <div className="flex justify-end gap-2 border-t pt-3">
        <Button type="button" variant="outline" onClick={onLimpar}>
          Limpar
        </Button>
        <Button type="button" onClick={onAplicar}>
          Aplicar
        </Button>
      </div>
    </div>
  );
}

function Campo({ rotulo, id, children }: { rotulo: string; id: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {rotulo}
      </Label>
      {children}
    </div>
  );
}

function Chip({
  ativo,
  onClick,
  children,
}: {
  ativo: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      type="button"
      variant={ativo ? 'default' : 'outline'}
      aria-pressed={ativo}
      onClick={onClick}
      className="rounded-full px-4"
    >
      {children}
    </Button>
  );
}
