'use client';

// "Montar a visão": indicador, gráfico, linhas e colunas; salvar a visão e as visões salvas.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@frota/ui';
import { useState, type ReactNode } from 'react';
import {
  GRAFICOS_VISAO,
  INDICADORES_VISAO,
  MAX_NOME_VISAO,
  ROTULOS_DIMENSAO_VISAO,
  ROTULOS_GRAFICO_VISAO,
  ROTULOS_INDICADOR_VISAO,
  dimensoesSelecionaveis,
  type ConfigVisao,
  type DimensaoVisao,
  type GraficoVisao,
  type IndicadorVisao,
} from '@/lib/visao-personalizada/config';
import type { VisaoSalva } from '@/lib/visao-personalizada/visoes-salvas';

const NENHUMA = 'nenhuma';

export interface MontarVisaoProps {
  config: ConfigVisao;
  onChange: (config: ConfigVisao) => void;
  /** null = não foi possível ler as visões salvas. */
  visoes: VisaoSalva[] | null;
  salvando: boolean;
  onSalvar: (nome: string) => Promise<boolean>;
  onCarregar: (visao: VisaoSalva) => void;
  onApagar: (visao: VisaoSalva) => void;
}

function Campo({ id, rotulo, children }: { id: string; rotulo: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {rotulo}
      </Label>
      {children}
    </div>
  );
}

function Escolha<T extends string>({
  id,
  rotulo,
  valor,
  opcoes,
  onChange,
}: {
  id: string;
  rotulo: string;
  valor: T;
  opcoes: { valor: T; rotulo: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <Campo id={id} rotulo={rotulo}>
      <Select value={valor} onValueChange={(v) => onChange(v as T)}>
        <SelectTrigger id={id} className="h-11 w-full data-[size=default]:h-11">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="rounded-xl">
          {opcoes.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.rotulo}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Campo>
  );
}

export function MontarVisao({
  config,
  onChange,
  visoes,
  salvando,
  onSalvar,
  onCarregar,
  onApagar,
}: MontarVisaoProps) {
  const [nome, setNome] = useState('');
  const [apagando, setApagando] = useState<VisaoSalva | null>(null);
  const dims = dimensoesSelecionaveis(config.indicador);
  const opcaoDim = (d: DimensaoVisao) => ({ valor: d, rotulo: ROTULOS_DIMENSAO_VISAO[d] });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold text-ink">
          <h2>Montar a visão</h2>
        </CardTitle>
        <CardDescription>Escolha o que medir e como cruzar.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Escolha<IndicadorVisao>
            id="visao-indicador"
            rotulo="Indicador"
            valor={config.indicador}
            opcoes={INDICADORES_VISAO.map((i) => ({
              valor: i,
              rotulo: ROTULOS_INDICADOR_VISAO[i],
            }))}
            onChange={(indicador) => onChange({ ...config, indicador })}
          />
          <Escolha<GraficoVisao>
            id="visao-grafico"
            rotulo="Gráfico"
            valor={config.grafico}
            opcoes={GRAFICOS_VISAO.map((g) => ({ valor: g, rotulo: ROTULOS_GRAFICO_VISAO[g] }))}
            onChange={(grafico) => onChange({ ...config, grafico })}
          />
          <Escolha<DimensaoVisao>
            id="visao-linhas"
            rotulo="Linhas"
            valor={config.linhas}
            opcoes={dims.map(opcaoDim)}
            onChange={(linhas) => onChange({ ...config, linhas })}
          />
          <Escolha<DimensaoVisao | typeof NENHUMA>
            id="visao-colunas"
            rotulo="Colunas"
            valor={config.colunas ?? NENHUMA}
            opcoes={[
              { valor: NENHUMA, rotulo: 'Nenhuma' },
              ...dims.filter((d) => d !== config.linhas).map(opcaoDim),
            ]}
            onChange={(c) => onChange({ ...config, colunas: c === NENHUMA ? null : c })}
          />
        </div>

        <form
          className="flex flex-col gap-1.5"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await onSalvar(nome)) setNome('');
          }}
        >
          <Label htmlFor="visao-nome" className="text-xs text-muted-foreground">
            Salvar esta visão
          </Label>
          <div className="flex gap-2">
            <Input
              id="visao-nome"
              value={nome}
              maxLength={MAX_NOME_VISAO}
              placeholder="Ex.: Diesel por cidade"
              onChange={(e) => setNome(e.target.value)}
              className="h-11"
            />
            <Button type="submit" disabled={salvando}>
              {salvando ? 'Salvando…' : 'Salvar'}
            </Button>
          </div>
        </form>

        <section aria-labelledby="visoes-salvas-titulo" className="flex flex-col gap-2">
          <h3 id="visoes-salvas-titulo" className="text-xs font-medium text-muted-foreground">
            Visões salvas
          </h3>
          {visoes === null ? (
            <p className="text-sm text-muted-foreground">
              Não foi possível carregar as visões salvas.
            </p>
          ) : visoes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma visão salva ainda.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {visoes.map((v) => (
                <li key={v.id} className="flex items-center rounded-full border">
                  <Button
                    type="button"
                    variant="ghost"
                    className="rounded-l-full rounded-r-none px-4"
                    onClick={() => onCarregar(v)}
                  >
                    {v.nome}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="rounded-l-none rounded-r-full"
                    aria-label={`Apagar a visão ${v.nome}`}
                    onClick={() => setApagando(v)}
                  >
                    ×
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>

      <Dialog open={!!apagando} onOpenChange={(aberto) => !aberto && setApagando(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{`Apagar a visão ${apagando?.nome ?? ''}?`}</DialogTitle>
            <DialogDescription>Só a visão salva some; os dados continuam.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                if (apagando) onApagar(apagando);
                setApagando(null);
              }}
            >
              Apagar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
