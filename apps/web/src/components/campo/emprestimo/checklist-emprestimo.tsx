'use client';

// Checklist de saída/devolução do empréstimo no celular (o viewLck do protótipo): fotos
// exigidas, hodômetro, combustível, perguntas Sim/Não e observações. Alvos de toque de 44 px.
import { Button, Input, Label, ToggleGroup, ToggleGroupItem, cn, toast } from '@frota/ui';
import { Check } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, useTransition } from 'react';
import { ListaErros } from '@/components/cadastro/lista-erros';
import { comprimir, lerGeo, prepararFoto } from '@/lib/campo/checklist/camera';
import type { Tarefa } from '@/lib/emprestimos/api';
import {
  errosDoChecklist,
  formDoChecklist,
  rascunhoVazio,
  rotuloEtapa,
  type RascunhoEmprestimo,
} from '@/lib/emprestimos/checklist';
import { CLASSE_TEXTAREA, NIVEIS_COMBUSTIVEL_TELA } from '@/lib/emprestimos/tela';

async function lerArquivo(arquivo: File, posicao: string) {
  const imagem = await createImageBitmap(arquivo);
  const blob = await comprimir(imagem, imagem.width, imagem.height);
  return prepararFoto(blob, posicao, new Date(), await lerGeo());
}

export function ChecklistEmprestimo({ tarefa }: { tarefa: Tarefa }) {
  const router = useRouter();
  const [r, setR] = useState<RascunhoEmprestimo>(rascunhoVazio);
  const [atual, setAtual] = useState(tarefa.fotosExigidas[0]?.posicao ?? null);
  const [previas, setPrevias] = useState<Record<string, string>>({});
  const [erros, setErros] = useState<string[]>([]);
  const [enviando, iniciar] = useTransition();
  const entrada = useRef<HTMLInputElement>(null);
  const etapa = rotuloEtapa(tarefa.etapa);
  const fotoAtual = tarefa.fotosExigidas.find((f) => f.posicao === atual) ?? null;

  async function capturar(arquivo: File | undefined) {
    if (!arquivo || !atual) return;
    try {
      const foto = await lerArquivo(arquivo, atual);
      setR((x) => ({ ...x, fotos: { ...x.fotos, [atual]: foto } }));
      setPrevias((p) => ({ ...p, [atual]: URL.createObjectURL(foto.blob) }));
      const proxima = tarefa.fotosExigidas.find((f) => f.posicao !== atual && !r.fotos[f.posicao]);
      if (proxima) setAtual(proxima.posicao);
    } catch (e) {
      toast.error((e as Error).message || 'Não foi possível usar a foto. Tire de novo.');
    }
  }

  function enviar() {
    const locais = errosDoChecklist(tarefa, r);
    setErros(locais);
    if (locais.length) return;
    iniciar(async () => {
      try {
        const res = await fetch(
          `/campo/emprestimo/${encodeURIComponent(tarefa.emprestimoId)}/enviar`,
          {
            method: 'POST',
            body: formDoChecklist(tarefa, r),
          },
        );
        const corpo = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          mensagens?: string[];
        };
        if (!res.ok || !corpo.ok) {
          setErros(
            corpo.mensagens?.length ? corpo.mensagens : ['Não foi possível enviar. Tente de novo.'],
          );
          return;
        }
        toast.success(`Checklist de ${etapa} registrado.`);
        router.push('/campo');
        router.refresh();
      } catch {
        setErros(['Sem conexão. Tente de novo quando tiver sinal.']);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold text-ink">
          Empréstimo {tarefa.codigo} · checklist de {etapa}
        </h1>
        <p className="text-2xl font-bold text-ink">{tarefa.veiculo.placa}</p>
        <p className="text-sm text-muted-foreground">
          {tarefa.veiculo.modelo} · {tarefa.departamentoOrigem} → {tarefa.departamentoDestino}
        </p>
      </header>
      <ListaErros erros={erros} />

      {fotoAtual && (
        <section className="flex flex-col gap-2" aria-label="Fotos">
          <div className="relative flex h-56 items-center justify-center overflow-hidden rounded-2xl bg-ink text-white">
            {previas[fotoAtual.posicao] ? (
              // eslint-disable-next-line @next/next/no-img-element -- blob: local, sem otimização
              <img
                src={previas[fotoAtual.posicao]}
                alt={`Foto tirada: ${fotoAtual.rotulo}`}
                className="absolute inset-0 size-full object-cover"
              />
            ) : (
              <p className="p-6 text-center text-base">Enquadre: {fotoAtual.rotulo}</p>
            )}
          </div>
          <p className="text-sm text-muted-foreground">{fotoAtual.instrucao}</p>
          <input
            ref={entrada}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            aria-label={`Foto: ${fotoAtual.rotulo}`}
            onChange={(e) => {
              void capturar(e.currentTarget.files?.[0]);
              e.currentTarget.value = '';
            }}
          />
          <Button type="button" className="h-11" onClick={() => entrada.current?.click()}>
            {previas[fotoAtual.posicao] ? 'Tirar de novo' : `Tirar foto: ${fotoAtual.rotulo}`}
          </Button>
          <ul className="grid grid-cols-2 gap-2">
            {tarefa.fotosExigidas.map((f) => (
              <li key={f.posicao}>
                <button
                  type="button"
                  onClick={() => setAtual(f.posicao)}
                  aria-pressed={f.posicao === atual}
                  className={cn(
                    'flex h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-sm',
                    f.posicao === atual ? 'border-primary text-primary' : 'text-ink',
                  )}
                >
                  {f.rotulo}
                  {r.fotos[f.posicao] && <Check aria-label="tirada" className="size-4 text-ok" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="emp-km">Hodômetro (km)</Label>
        <Input
          id="emp-km"
          className="h-11 tabular-nums"
          inputMode="numeric"
          placeholder={`A partir de ${tarefa.kmMinimo.toLocaleString('pt-BR')}`}
          value={r.km}
          onChange={(e) => setR((x) => ({ ...x, km: e.target.value }))}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <span id="emp-nivel" className="text-sm font-medium">
          Nível de combustível
        </span>
        <ToggleGroup
          type="single"
          variant="outline"
          aria-labelledby="emp-nivel"
          value={r.nivel ?? ''}
          onValueChange={(v) =>
            v && setR((x) => ({ ...x, nivel: v as RascunhoEmprestimo['nivel'] }))
          }
          className="grid w-full grid-cols-5"
        >
          {NIVEIS_COMBUSTIVEL_TELA.map((n) => (
            <ToggleGroupItem key={n.valor} value={n.valor} className="h-11 text-xs">
              {n.rotulo}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <ul className="flex flex-col gap-3">
        {tarefa.perguntas.map((p) => (
          <li key={p.codigo} className="flex flex-col gap-2 rounded-xl border bg-card p-3">
            <span id={`emp-p-${p.codigo}`} className="font-medium text-ink">
              {p.rotulo}
            </span>
            <ToggleGroup
              type="single"
              variant="outline"
              aria-labelledby={`emp-p-${p.codigo}`}
              value={r.respostas[p.codigo] ?? ''}
              onValueChange={(v) =>
                v &&
                setR((x) => ({
                  ...x,
                  respostas: { ...x.respostas, [p.codigo]: v as 'sim' | 'nao' },
                }))
              }
              className="grid w-full grid-cols-2"
            >
              <ToggleGroupItem value="sim" className="h-11">
                Sim
              </ToggleGroupItem>
              <ToggleGroupItem value="nao" className="h-11">
                Não
              </ToggleGroupItem>
            </ToggleGroup>
          </li>
        ))}
      </ul>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="emp-obs">Observações</Label>
        <textarea
          id="emp-obs"
          rows={3}
          maxLength={2000}
          value={r.observacoes}
          onChange={(e) => setR((x) => ({ ...x, observacoes: e.target.value }))}
          className={CLASSE_TEXTAREA}
        />
      </div>

      <Button type="button" className="h-11" disabled={enviando} onClick={enviar}>
        {enviando ? 'Enviando…' : 'Enviar checklist'}
      </Button>
      <Link
        href="/campo"
        className="flex h-11 items-center justify-center text-sm text-muted-foreground"
      >
        Cancelar
      </Link>
    </div>
  );
}
