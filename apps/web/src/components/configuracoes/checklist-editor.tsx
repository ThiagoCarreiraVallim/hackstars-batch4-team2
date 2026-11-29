'use client';
// "Checklist semanal (padrão do grupo)": fotos e perguntas ficam em rascunho até "Salvar nova
// versão", que mostra o que muda e grava a versão N+1 pela Server Action. Validação ao vivo com
// as mesmas regras da API (@frota/domain).
import {
  Badge,
  Button,
  Checkbox,
  Dialog,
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  toast,
} from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import type { ResultadoChecklist } from '@/lib/configuracoes/acoes';
import type { CorpoNovaVersao, ModeloChecklist, VersaoChecklist } from '@/lib/configuracoes/api';
import {
  formatarDataHoraCompleta,
  nomeDoAutor,
  rodapeVersao,
} from '@/lib/configuracoes/apresentacao';
import {
  CATEGORIAS_CHAMADO,
  adicionarPergunta,
  alterarPergunta,
  alternarFoto,
  blocosDoRascunho,
  corpoNovaVersao,
  rascunhoInicial,
  removerPerguntaNova,
  resumoRascunho,
  validarRascunho,
  type PerguntaRascunho,
} from '@/lib/configuracoes/checklist';

export interface ChecklistEditorProps {
  modelo: ModeloChecklist;
  versoes: VersaoChecklist[];
  acao: (modeloId: string, corpo: CorpoNovaVersao) => Promise<ResultadoChecklist>;
}

function LinhaPergunta({
  p,
  alterar,
  remover,
}: {
  p: PerguntaRascunho;
  alterar: (m: Parameters<typeof alterarPergunta>[2]) => void;
  remover: () => void;
}) {
  const id = `pergunta-${p.chave}`;
  return (
    <li className="flex flex-col gap-2 border-b border-border/60 py-3 last:border-b-0">
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <Checkbox
          id={id}
          checked={p.ativo}
          onCheckedChange={(v) => alterar({ ativo: v === true })}
          className="size-5"
        />
        <Label htmlFor={id} className={p.ativo ? 'text-ink' : 'text-muted-foreground line-through'}>
          {p.rotulo}
        </Label>
        {p.abreChamado && <Badge variant="info">abre chamado</Badge>}
        {p.id === null && <Badge variant="neutro">nova</Badge>}
        {p.id === null && (
          <Button type="button" variant="ghost" onClick={remover}>
            Remover
          </Button>
        )}
      </div>
      {p.tipo === 'sim_nao' && (
        <div className="flex flex-wrap items-end gap-3 pl-8">
          <div className="flex min-h-11 items-center gap-2">
            <Checkbox
              id={`${id}-chamado`}
              checked={p.abreChamado}
              onCheckedChange={(v) => alterar({ abreChamado: v === true })}
            />
            <Label htmlFor={`${id}-chamado`}>Abre chamado</Label>
          </div>
          <div className="flex flex-col gap-1">
            <Label htmlFor={`${id}-problema`} className="text-xs text-muted-foreground">
              É problema quando a resposta é
            </Label>
            <Select
              value={p.respostaProblema ?? 'sim'}
              onValueChange={(v) => alterar({ respostaProblema: v === 'nao' ? 'nao' : 'sim' })}
            >
              <SelectTrigger id={`${id}-problema`} className="h-11 w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sim">Sim</SelectItem>
                <SelectItem value="nao">Não</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {p.abreChamado && (
            <div className="flex flex-col gap-1">
              <Label htmlFor={`${id}-categoria`} className="text-xs text-muted-foreground">
                Categoria do chamado
              </Label>
              <Select
                value={p.categoriaChamado ?? undefined}
                onValueChange={(v) => alterar({ categoriaChamado: v })}
              >
                <SelectTrigger
                  id={`${id}-categoria`}
                  className="h-11 w-48"
                  aria-invalid={!p.categoriaChamado}
                >
                  <SelectValue placeholder="Escolha a categoria" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIAS_CHAMADO.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function Historico({ versoes }: { versoes: VersaoChecklist[] }) {
  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button type="button" variant="link" className="h-11 px-0">
          Ver versões anteriores
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Versões do checklist</SheetTitle>
          <SheetDescription>
            Cada checklist feito continua ligado à versão em que foi respondido.
          </SheetDescription>
        </SheetHeader>
        {versoes.length === 0 ? (
          <p className="px-4 text-sm text-muted-foreground">Sem histórico ainda.</p>
        ) : (
          <ol className="flex flex-col gap-4 px-4 pb-6">
            {versoes.map((v) => (
              <li key={v.id} className="rounded-lg border border-border p-3">
                <p className="flex items-center gap-2 font-semibold text-ink">
                  Versão {v.versao}
                  {v.ativo && <Badge variant="ok">vigente</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">
                  {nomeDoAutor(v.atualizadoPorNome, v.atualizadoPor)} ·{' '}
                  {formatarDataHoraCompleta(v.atualizadoEm)}
                </p>
                <ul className="mt-2 list-disc pl-5 text-sm">
                  {v.resumo.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </SheetContent>
    </Sheet>
  );
}

export function ChecklistEditor({ modelo, versoes, acao }: ChecklistEditorProps) {
  const router = useRouter();
  const [rascunho, setRascunho] = useState(() => rascunhoInicial(modelo));
  const [nova, setNova] = useState('');
  const [confirmar, setConfirmar] = useState(false);
  const [conflito, setConflito] = useState<string | null>(null);
  const [errosApi, setErrosApi] = useState<string[]>([]);
  const [pendente, iniciar] = useTransition();

  const erros = useMemo(() => validarRascunho(modelo, rascunho), [modelo, rascunho]);
  const resumo = useMemo(() => resumoRascunho(modelo, rascunho), [modelo, rascunho]);
  const blocos = blocosDoRascunho(rascunho);

  const salvar = () =>
    iniciar(async () => {
      const r = await acao(modelo.id, corpoNovaVersao(modelo, rascunho));
      setConfirmar(false);
      if (r.ok) {
        setErrosApi([]);
        toast.success(`Checklist salvo (versão ${r.versao}).`);
        router.refresh();
        return;
      }
      if (r.conflito) setConflito(r.erro);
      setErrosApi(r.mensagens.length ? r.mensagens : [r.erro]);
      toast.error(r.erro);
    });

  const adicionar = () => {
    setRascunho((r) => adicionarPergunta(r, nova));
    setNova('');
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">{rodapeVersao(modelo)}</p>
        <Historico versoes={versoes} />
      </div>

      {conflito && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg bg-atencao-suave px-4 py-3 text-sm text-atencao"
        >
          <span className="font-semibold">{conflito}</span>
          <Button type="button" variant="outline" onClick={() => router.refresh()}>
            Recarregar
          </Button>
        </div>
      )}

      <section aria-labelledby="fotos-checklist" className="flex flex-col gap-2">
        <h3 id="fotos-checklist" className="font-semibold text-ink">
          Fotos
        </h3>
        <ul className="grid gap-1 sm:grid-cols-2">
          {rascunho.fotos.map((f) => (
            <li key={f.id} className="flex min-h-11 items-center gap-3">
              <Checkbox
                id={`foto-${f.id}`}
                checked={f.ativo}
                disabled={f.travada}
                onCheckedChange={(v) => setRascunho((r) => alternarFoto(r, f.id, v === true))}
                className="size-5"
              />
              <Label htmlFor={`foto-${f.id}`}>{f.rotulo}</Label>
              {f.travada && (
                <span className="text-xs text-muted-foreground">
                  sempre ligada: a IA lê o hodômetro desta foto
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="perguntas-checklist" className="flex flex-col gap-3">
        <h3 id="perguntas-checklist" className="font-semibold text-ink">
          Perguntas
        </h3>
        {blocos.map((b) => {
          const ligadas = b.perguntas.filter((p) => p.ativo).length;
          const simNao = b.perguntas.some((p) => p.tipo === 'sim_nao');
          return (
            <details key={b.titulo} open={simNao} className="rounded-lg border border-border px-4">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 font-medium text-ink">
                {b.titulo}
                <span className="text-xs text-muted-foreground tabular-nums">
                  {ligadas} de {b.perguntas.length} ligadas
                </span>
              </summary>
              <ul>
                {b.perguntas.map((p) => (
                  <LinhaPergunta
                    key={p.chave}
                    p={p}
                    alterar={(m) => setRascunho((r) => alterarPergunta(r, p.chave, m))}
                    remover={() => setRascunho((r) => removerPerguntaNova(r, p.chave))}
                  />
                ))}
              </ul>
            </details>
          );
        })}
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex min-w-64 flex-1 flex-col gap-1.5">
            <Label htmlFor="nova-pergunta">Nova pergunta (Sim/Não)</Label>
            <Input
              id="nova-pergunta"
              value={nova}
              maxLength={120}
              onChange={(e) => setNova(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  adicionar();
                }
              }}
              placeholder="Ex.: Vidros sem trinca?"
              className="h-11"
            />
          </div>
          <Button type="button" variant="outline" onClick={adicionar} disabled={!nova.trim()}>
            Adicionar
          </Button>
        </div>
      </section>

      {(erros.length > 0 || errosApi.length > 0) && (
        <ul
          role="alert"
          className="list-disc rounded-lg bg-critico-suave py-3 pr-4 pl-8 text-sm text-critico"
        >
          {[...new Set([...erros, ...errosApi])].map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center justify-end gap-3">
        {resumo.length === 0 && (
          <span className="text-sm text-muted-foreground">Nenhuma mudança no rascunho.</span>
        )}
        <Button
          type="button"
          onClick={() => setConfirmar(true)}
          disabled={resumo.length === 0 || erros.length > 0 || pendente}
        >
          Salvar nova versão
        </Button>
      </div>

      <Dialog open={confirmar} onOpenChange={setConfirmar}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>O que muda nesta versão</DialogTitle>
            <DialogDescription>
              Vira a versão {modelo.versao + 1}. O condutor vê a mudança no próximo checklist.
            </DialogDescription>
          </DialogHeader>
          <ul className="list-disc pl-5 text-sm">
            {resumo.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setConfirmar(false)}>
              Voltar
            </Button>
            <Button type="button" onClick={salvar} disabled={pendente}>
              {pendente ? 'Salvando…' : `Salvar versão ${modelo.versao + 1}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
