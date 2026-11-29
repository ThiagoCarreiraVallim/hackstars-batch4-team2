'use client';

// "Abrir chamado" do /campo (novoCh do protótipo): tipo com prazo e prioridade fixos (C5),
// descrição e evidências com SHA-256 calculado aqui e conferido no servidor. Envia multipart
// para /campo/chamado/enviar; veículo e condutor saem da sessão no servidor, não daqui.
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@frota/ui';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import { Alerta } from '@/components/campo/estados';
import { Evidencias, type EvidenciaAnexada } from '@/components/campo/evidencias';
import {
  CATEGORIAS_CHAMADO,
  MAX_DESCRICAO,
  categoriaChamado,
  erroDoFormulario,
  lerRespostaEnvio,
  sha256NoNavegador,
  textoPrazo,
  validarNovaEvidencia,
} from '@/lib/campo/chamados';
import { formatarPlaca } from '@/lib/formatar';

export interface ChamadoCampoFormProps {
  /** Placa do veículo atual (só para mostrar; o servidor usa o da sessão). */
  placa?: string;
  categoriaInicial?: string;
}

type Resultado = { ok: boolean; mensagem: string };

const CLASSE_TEXTAREA =
  'min-h-28 w-full min-w-0 resize-y rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20';

export function ChamadoCampoForm({ placa, categoriaInicial = '' }: ChamadoCampoFormProps) {
  const router = useRouter();
  const [categoria, setCategoria] = useState(categoriaInicial);
  const [descricao, setDescricao] = useState('');
  const [itens, setItens] = useState<EvidenciaAnexada[]>([]);
  const [erroEvidencia, setErroEvidencia] = useState<string | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  // Uma chave de idempotência por formulário: reenvio depois de erro de rede não duplica.
  const chave = useRef<string | null>(null);

  const atual = categoriaChamado(categoria);

  async function adicionar(arquivos: File[]) {
    setErroEvidencia(null);
    setResultado(null);
    setCalculando(true);
    const medidos: File[] = itens.map((i) => i.arquivo);
    const novos: EvidenciaAnexada[] = [];
    try {
      for (const arquivo of arquivos) {
        const erro = validarNovaEvidencia(medidos, arquivo);
        if (erro) {
          setErroEvidencia(erro);
          break;
        }
        novos.push({
          id: crypto.randomUUID(),
          arquivo,
          sha256: await sha256NoNavegador(arquivo),
          em: new Date(),
        });
        medidos.push(arquivo);
      }
    } catch {
      setErroEvidencia('Não foi possível ler o arquivo. Tente de novo.');
    }
    setItens((lista) => [...lista, ...novos]);
    setCalculando(false);
  }

  function remover(id: string) {
    setErroEvidencia(null);
    setItens((lista) => lista.filter((i) => i.id !== id));
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const erro = erroDoFormulario({ categoria, descricao, arquivos: itens.map((i) => i.arquivo) });
    if (erro) {
      setResultado({ ok: false, mensagem: erro });
      return;
    }
    const fd = new FormData(e.currentTarget);
    chave.current ??= crypto.randomUUID();
    fd.set('chave', chave.current);
    for (const i of itens) {
      fd.append('evidencia', i.arquivo, i.arquivo.name);
      fd.append('sha256', i.sha256);
    }
    setEnviando(true);
    setResultado(null);
    let r: Resultado;
    try {
      const res = await fetch('/campo/chamado/enviar', { method: 'POST', body: fd });
      r = lerRespostaEnvio(await res.json().catch(() => null));
    } catch {
      r = { ok: false, mensagem: 'Sem conexão com o servidor. Tente de novo.' };
    }
    setEnviando(false);
    setResultado(r);
    if (r.ok) {
      setCategoria('');
      setDescricao('');
      setItens([]);
      setErroEvidencia(null);
      chave.current = null;
      router.refresh();
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Abrir chamado</CardTitle>
        {placa && <CardDescription>Veículo {formatarPlaca(placa)}</CardDescription>}
      </CardHeader>
      <CardContent>
        <form onSubmit={enviar} noValidate className="flex min-w-0 flex-col gap-4">
          <input type="hidden" name="categoria" value={categoria} />

          <div className="flex flex-col gap-2">
            <Label htmlFor="chamado-tipo">Tipo</Label>
            <Select
              value={categoria}
              onValueChange={(v) => {
                setCategoria(v);
                setResultado(null);
              }}
            >
              <SelectTrigger id="chamado-tipo" className="w-full data-[size=default]:h-11">
                <SelectValue placeholder="Escolha o tipo do problema" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIAS_CHAMADO.map((c) => (
                  <SelectItem key={c.nome} value={c.nome} className="min-h-11">
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {atual && (
              <p className="text-sm text-muted-foreground tabular-nums">{textoPrazo(atual)}</p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="chamado-descricao">O que aconteceu</Label>
            <textarea
              id="chamado-descricao"
              name="descricao"
              required
              minLength={5}
              maxLength={MAX_DESCRICAO}
              rows={4}
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className={CLASSE_TEXTAREA}
            />
            <p className="text-right text-xs text-muted-foreground tabular-nums">
              {descricao.length}/{MAX_DESCRICAO}
            </p>
          </div>

          <Evidencias
            categoria={categoria}
            itens={itens}
            erro={erroEvidencia}
            ocupado={calculando}
            onAdicionar={(a) => void adicionar(a)}
            onRemover={remover}
          />

          {resultado && <Alerta tom={resultado.ok ? 'ok' : 'critico'}>{resultado.mensagem}</Alerta>}

          <Button type="submit" disabled={enviando || calculando} className="w-full text-base">
            {enviando ? 'Enviando…' : 'Enviar chamado'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
