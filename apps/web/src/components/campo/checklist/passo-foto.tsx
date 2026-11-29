'use client';

// Passo 1: uma foto guiada. Câmera ao vivo (getUserMedia, câmera traseira) dentro da moldura;
// sem permissão ou sem getUserMedia, cai no <input capture> (câmera do celular, sem galeria).
import { Button, cn } from '@frota/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { VisorCamera } from '@/components/visor-camera';
import type { ModeloCampo } from '@/lib/campo/checklist/api';
import { comprimir, lerGeo, prepararFoto, suportaCameraAoVivo } from '@/lib/campo/checklist/camera';
import type { FotoCapturada } from '@/lib/campo/checklist/rascunho';

export interface PassoFotoProps {
  foto: ModeloCampo['fotos'][number];
  indice: number;
  total: number;
  /** Foto já tirada nesta posição (voltar para revisar). */
  capturada?: FotoCapturada;
  rotuloUsar?: string;
  onPronta: (foto: FotoCapturada) => void;
  onVoltar?: () => void;
}

type Modo = 'iniciando' | 'ao_vivo' | 'fallback' | 'revisar';

export const TEXTO_FALLBACK =
  'Não conseguimos abrir a câmera. Toque para usar a câmera do celular.';

export function BarraProgresso({ atual, total }: { atual: number; total: number }) {
  return (
    <div
      role="progressbar"
      aria-label={`Foto ${atual} de ${total}`}
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={atual}
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn('h-1.5 rounded-full', i < atual ? 'bg-primary' : 'bg-border')}
        />
      ))}
    </div>
  );
}

export function PassoFoto({
  foto,
  indice,
  total,
  capturada,
  rotuloUsar,
  onPronta,
  onVoltar,
}: PassoFotoProps) {
  const [modo, setModo] = useState<Modo>(capturada ? 'revisar' : 'iniciando');
  const [atual, setAtual] = useState<FotoCapturada | null>(capturada ?? null);
  const [erro, setErro] = useState<string | null>(null);
  const [processando, setProcessando] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const parar = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };

  useEffect(() => {
    if (modo !== 'iniciando') return;
    let cancelado = false;
    const abrir = async () => {
      if (!suportaCameraAoVivo()) throw new Error('sem getUserMedia');
      return navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
    };
    abrir()
      .then((s) => {
        if (cancelado) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        setModo('ao_vivo');
      })
      .catch(() => !cancelado && setModo('fallback'));
    return () => {
      cancelado = true;
    };
  }, [modo]);

  useEffect(() => {
    if (modo === 'ao_vivo' && video.current && stream.current) {
      video.current.srcObject = stream.current;
      void video.current.play().catch(() => undefined);
    }
  }, [modo]);

  useEffect(() => parar, []);

  const url = useMemo(() => (atual ? URL.createObjectURL(atual.blob) : null), [atual]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);

  async function finalizar(fonte: CanvasImageSource, largura: number, altura: number) {
    setProcessando(true);
    setErro(null);
    try {
      const blob = await comprimir(fonte, largura, altura);
      const pronta = await prepararFoto(blob, foto.posicao, new Date(), await lerGeo());
      parar();
      setAtual(pronta);
      setModo('revisar');
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setProcessando(false);
    }
  }

  async function tirar() {
    const v = video.current;
    if (!v || !v.videoWidth) return;
    await finalizar(v, v.videoWidth, v.videoHeight);
  }

  async function doArquivo(arquivo: File | undefined) {
    if (!arquivo) return;
    try {
      const bitmap = await createImageBitmap(arquivo);
      await finalizar(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
    } catch {
      setErro('Não foi possível ler a foto. Tire de novo.');
    }
  }

  const painel = foto.posicao.startsWith('painel');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-muted-foreground tabular-nums">
          Foto {indice + 1} de {total}
        </span>
      </div>
      <BarraProgresso atual={indice + 1} total={total} />
      <div>
        <h2 className="text-lg font-bold text-ink">{foto.rotulo}</h2>
        <p className="text-sm text-muted-foreground">{foto.instrucao}</p>
      </div>

      <VisorCamera
        estado={modo === 'revisar' ? 'boa' : modo === 'ao_vivo' ? 'ao_vivo' : 'captura'}
        titulo={foto.rotulo}
        painel={painel}
        anterior={null}
        gps="Câmera do app · sem galeria"
        foto={url ?? undefined}
        video={
          <video
            ref={video}
            playsInline
            muted
            autoPlay
            className="size-full object-cover"
            aria-hidden="true"
          />
        }
      />

      {erro && (
        <p role="alert" className="text-sm text-critico">
          {erro}
        </p>
      )}

      <div className="flex flex-col gap-2">
        {modo === 'ao_vivo' && (
          <Button className="min-h-14 w-full text-base" disabled={processando} onClick={tirar}>
            {processando ? 'Processando…' : 'Tirar foto'}
          </Button>
        )}
        {modo === 'fallback' && (
          <label className="flex min-h-14 w-full cursor-pointer items-center justify-center rounded-md border border-dashed p-3 text-center text-sm font-medium text-ink">
            {processando ? 'Processando…' : TEXTO_FALLBACK}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              onChange={(e) => void doArquivo(e.target.files?.[0])}
            />
          </label>
        )}
        {modo === 'revisar' && atual && (
          <>
            <Button className="min-h-14 w-full text-base" onClick={() => onPronta(atual)}>
              {rotuloUsar ?? 'Usar foto e seguir'}
            </Button>
            <Button
              variant="ghost"
              className="w-full"
              onClick={() => {
                setAtual(null);
                setModo('iniciando');
              }}
            >
              Tirar de novo
            </Button>
          </>
        )}
        {onVoltar && (
          <Button variant="outline" className="w-full" onClick={onVoltar}>
            Voltar
          </Button>
        )}
      </div>
    </div>
  );
}
