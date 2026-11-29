'use client';

// Bloco "Evidências" do Abrir chamado (evBloco do protótipo): selo de obrigatoriedade, botões
// de foto, vídeo e documento (câmera traseira no celular) e a lista com o código SHA-256.
// O formulário guarda os arquivos e calcula o código; este bloco só mostra e avisa.
import { Badge, Button, buttonVariants, cn } from '@frota/ui';
import { FileText, Image as ImageIcon, Video } from 'lucide-react';
import type { ChangeEvent } from 'react';
import {
  MAX_EVIDENCIAS,
  codigoEvidencia,
  evidenciaObrigatoria,
  tipoEvidencia,
} from '@/lib/campo/chamados';

export interface EvidenciaAnexada {
  id: string;
  arquivo: File;
  sha256: string;
  em: Date;
}

export interface EvidenciasProps {
  categoria: string;
  itens: readonly EvidenciaAnexada[];
  erro?: string | null;
  /** Calculando o código de um arquivo novo. */
  ocupado?: boolean;
  onAdicionar: (arquivos: File[]) => void;
  onRemover: (id: string) => void;
}

const BOTOES = [
  { rotulo: '+ Foto', accept: 'image/*', capture: 'environment' },
  { rotulo: '+ Vídeo', accept: 'video/*', capture: 'environment' },
  { rotulo: '+ Documento', accept: 'application/pdf,image/*' },
] as const;

function Icone({ mimetype }: { mimetype: string }) {
  const tipo = tipoEvidencia(mimetype);
  const Comp = tipo === 'video' ? Video : tipo === 'documento' ? FileText : ImageIcon;
  return <Comp aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />;
}

export function Evidencias({
  categoria,
  itens,
  erro,
  ocupado = false,
  onAdicionar,
  onRemover,
}: EvidenciasProps) {
  const cheio = itens.length >= MAX_EVIDENCIAS;
  const travado = cheio || ocupado;

  function aoEscolher(e: ChangeEvent<HTMLInputElement>) {
    const arquivos = Array.from(e.target.files ?? []);
    // limpa para poder escolher o mesmo arquivo de novo depois de remover
    e.target.value = '';
    if (arquivos.length) onAdicionar(arquivos);
  }

  return (
    <fieldset className="flex min-w-0 flex-col gap-3">
      <legend className="mb-2 flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
        Evidências
        {evidenciaObrigatoria(categoria) ? (
          <Badge variant="critico">obrigatória para {categoria}</Badge>
        ) : (
          <Badge variant="neutro">recomendada</Badge>
        )}
        <span className="text-xs font-normal text-muted-foreground tabular-nums">
          {itens.length}/{MAX_EVIDENCIAS}
        </span>
      </legend>

      <div className="grid grid-cols-3 gap-2">
        {BOTOES.map((b) => (
          <label
            key={b.rotulo}
            aria-disabled={travado || undefined}
            className={cn(
              buttonVariants({ variant: 'outline' }),
              'min-h-11 cursor-pointer px-2 focus-within:ring-[3px] focus-within:ring-ring/50',
              travado && 'pointer-events-none opacity-50',
            )}
          >
            {b.rotulo}
            <input
              type="file"
              accept={b.accept}
              {...('capture' in b ? { capture: b.capture } : {})}
              disabled={travado}
              className="sr-only"
              onChange={aoEscolher}
            />
          </label>
        ))}
      </div>

      {ocupado && (
        <p role="status" className="text-xs text-muted-foreground">
          Calculando o código do arquivo…
        </p>
      )}
      {erro && (
        <p role="alert" className="text-sm font-medium text-critico">
          {erro}
        </p>
      )}

      {itens.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
          {itens.map((i) => (
            <li key={i.id} className="flex items-center gap-3 py-1 pr-1 pl-3">
              <Icone mimetype={i.arquivo.type} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-medium text-ink">{i.arquivo.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {codigoEvidencia(i.sha256, i.em)}
                </span>
              </span>
              <Button
                type="button"
                variant="ghost"
                aria-label={`Remover ${i.arquivo.name}`}
                onClick={() => onRemover(i.id)}
              >
                Remover
              </Button>
            </li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
