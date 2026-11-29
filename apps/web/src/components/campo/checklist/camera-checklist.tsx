'use client';

// Câmera do checklist em tela cheia (#86). Uma stream só (câmera traseira) enquanto o modal está
// aberto; cada foto é congelada, comprimida e pré-validada na hora. Aprovada segue sozinha para
// a próxima; reprovada mostra motivo e dica com "Tirar de novo". Sem câmera: <input capture>.
import { Button, cn } from '@frota/ui';
import {
  Check,
  Clock,
  Flashlight,
  FlashlightOff,
  LoaderCircle,
  RotateCcw,
  TriangleAlert,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from 'react';
import type { ModeloCampo } from '@/lib/campo/checklist/api';
import { comprimir, lerGeo, prepararFoto, suportaCameraAoVivo } from '@/lib/campo/checklist/camera';
import {
  ESPERA_APROVADA_MS,
  ESPERA_INDEFINIDA_MS,
  RESTRICOES_CAMERA,
  iniciarCaptura,
  molduraDaFoto,
  podeUsarAssimMesmo,
  posicaoAtual,
  reduzirCaptura,
  statusMiniatura,
  type FaseCaptura,
  type Moldura,
  type StatusMiniatura,
} from '@/lib/campo/checklist/captura';
import { preValidarNoNavegador, type PreValidacao } from '@/lib/campo/checklist/pre-validacao';
import type { FotoCapturada } from '@/lib/campo/checklist/rascunho';

type FotoExigida = ModeloCampo['fotos'][number];
export type ModoCamera = 'iniciando' | 'ao_vivo' | 'fallback';

export const TEXTO_FALLBACK = 'Não conseguimos abrir a câmera. Use o botão para tirar a foto.';

export function BarraProgresso({ feitas, total }: { feitas: number; total: number }) {
  return (
    <div
      role="progressbar"
      aria-label={`${feitas} de ${total} fotos`}
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={feitas}
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn('h-1.5 rounded-full', i < feitas ? 'bg-primary' : 'bg-white/30')}
        />
      ))}
    </div>
  );
}

const FORMA: Record<Moldura, string> = {
  veiculo: 'aspect-[16/10] w-[88%] rounded-3xl',
  placa: 'aspect-[3/1] w-[62%] rounded-xl',
  painel: 'aspect-[2/1] w-[84%] rounded-3xl',
  pneu: 'aspect-square w-[64%] rounded-full',
  livre: 'aspect-[4/3] w-[80%] rounded-3xl',
};

function Contorno({ tipo }: { tipo: Moldura }) {
  const comum = {
    viewBox: '0 0 240 120',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 3,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
    className: 'w-3/4 opacity-40',
  };
  if (tipo === 'veiculo')
    return (
      <svg {...comum}>
        <path d="M12 80V60h58l22-28h58l14 28h64v20z" />
        <circle cx="58" cy="86" r="16" />
        <circle cx="184" cy="86" r="16" />
      </svg>
    );
  if (tipo === 'painel')
    return (
      <svg {...comum}>
        <circle cx="80" cy="64" r="40" />
        <circle cx="170" cy="64" r="30" />
        <path d="M80 64l22-20M170 64l14-14M60 100h40" />
      </svg>
    );
  if (tipo === 'pneu')
    return (
      <svg {...comum} viewBox="0 0 120 120">
        <circle cx="60" cy="60" r="34" />
        <circle cx="60" cy="60" r="12" />
      </svg>
    );
  return null;
}

/** Moldura-guia do enquadramento, pelo tipo de foto do modelo. */
export function MolduraGuia({ tipo }: { tipo: Moldura }) {
  return (
    <div
      data-moldura={tipo}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center"
    >
      <div
        className={cn(
          'flex items-center justify-center border-[3px] border-dashed border-white/85 text-white',
          FORMA[tipo],
        )}
      >
        <Contorno tipo={tipo} />
      </div>
    </div>
  );
}

const ICONE_STATUS: Record<Exclude<StatusMiniatura, 'vazia'>, ReactNode> = {
  aprovada: <Check className="size-3.5" />,
  atencao: <TriangleAlert className="size-3.5" />,
  conferir: <Clock className="size-3.5" />,
};
const COR_STATUS: Record<Exclude<StatusMiniatura, 'vazia'>, string> = {
  aprovada: 'bg-ok',
  atencao: 'bg-atencao',
  conferir: 'bg-info',
};
const TEXTO_STATUS: Record<StatusMiniatura, string> = {
  aprovada: 'aprovada',
  atencao: 'para a gestão conferir',
  conferir: 'vamos conferir depois',
  vazia: 'falta tirar',
};

function UrlDaFoto({
  foto,
  children,
}: {
  foto?: FotoCapturada;
  children: (url: string | null) => ReactNode;
}) {
  const url = useMemo(() => (foto ? URL.createObjectURL(foto.blob) : null), [foto]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return <>{children(url)}</>;
}

export interface MiniaturaCamera {
  posicao: string;
  rotulo: string;
  foto?: FotoCapturada;
}

export function textoDoStatus(fase: FaseCaptura, analisando: boolean, r: PreValidacao | null) {
  if (analisando || fase === 'analisando') return 'Analisando foto…';
  if (fase === 'aprovada') return 'Foto aprovada';
  if (fase === 'reprovada') return `Foto reprovada. ${r?.motivo ?? ''}`.trim();
  if (fase === 'indefinida') return 'Vamos conferir depois';
  return '';
}

export interface TelaCameraProps {
  foto: FotoExigida;
  indice: number;
  total: number;
  feitas: number;
  fase: FaseCaptura;
  /** Toque no botão até a foto congelar (antes de `analisando`). */
  congelando?: boolean;
  modo: ModoCamera;
  resultado: PreValidacao | null;
  podeUsarAssimMesmo: boolean;
  /** null = o aparelho não tem lanterna controlável. */
  lanterna: boolean | null;
  previaUrl: string | null;
  miniaturas: MiniaturaCamera[];
  erro?: string | null;
  video?: ReactNode;
  onCapturar: () => void;
  onArquivo: (arquivo: File | undefined) => void;
  onTirarDeNovo: () => void;
  onUsarAssimMesmo: () => void;
  onLanterna: () => void;
  onAbrir: (indice: number) => void;
  onFechar: () => void;
}

/** Tela da câmera (sem estado): fixa na tela inteira, fundo preto, safe-area. */
export function TelaCamera(p: TelaCameraProps) {
  const analisando = p.fase === 'analisando' || Boolean(p.congelando);
  const status = textoDoStatus(p.fase, analisando, p.resultado);
  const ocupado = analisando || p.fase === 'aprovada';
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Câmera: ${p.foto.rotulo}`}
      className="fixed inset-0 z-50 flex h-dvh w-full touch-manipulation flex-col overflow-hidden bg-black text-white select-none"
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <header className="flex flex-col gap-2 px-4 pt-3 pb-2">
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 flex-1 truncate text-base font-bold">
            {p.foto.rotulo} ·{' '}
            <span className="tabular-nums">
              {p.indice + 1} de {p.total}
            </span>
          </h2>
          <button
            type="button"
            aria-label="Fechar câmera"
            onClick={p.onFechar}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-white/15 active:bg-white/30"
          >
            <X className="size-6" />
          </button>
        </div>
        <BarraProgresso feitas={p.feitas} total={p.total} />
      </header>

      <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
        {p.video}
        {p.previaUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- blob: local, sem otimização
          <img src={p.previaUrl} alt="" className="absolute inset-0 size-full object-cover" />
        )}
        {p.modo === 'fallback' && !p.previaUrl && (
          <p className="absolute inset-0 flex items-center justify-center p-8 text-center text-base">
            {TEXTO_FALLBACK}
          </p>
        )}
        {p.fase === 'camera' && !analisando && p.modo !== 'fallback' && (
          <MolduraGuia tipo={molduraDaFoto(p.foto.posicao)} />
        )}
        {analisando && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55">
            <LoaderCircle className="size-12 animate-spin" aria-hidden="true" />
            <p className="text-lg font-semibold">Analisando foto…</p>
          </div>
        )}
        {p.fase === 'aprovada' && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <p className="flex items-center gap-2 rounded-full bg-ok px-6 py-3 text-lg font-bold text-white shadow-lg">
              <Check className="size-6" aria-hidden="true" /> Foto aprovada
            </p>
          </div>
        )}
        {p.fase === 'indefinida' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/40 p-6 text-center">
            <p className="flex items-center gap-2 rounded-full bg-info px-6 py-3 text-lg font-bold text-white shadow-lg">
              <Clock className="size-6" aria-hidden="true" /> Vamos conferir depois
            </p>
            {p.resultado?.motivo && <p className="text-sm text-white/90">{p.resultado.motivo}</p>}
          </div>
        )}
      </div>

      <footer className="flex flex-col gap-3 px-4 pt-3 pb-4">
        {p.fase === 'reprovada' ? (
          <div className="flex flex-col gap-2 rounded-2xl bg-card p-4 text-ink">
            <p className="flex w-fit items-center gap-2 rounded-full bg-critico px-3 py-1 text-sm font-bold text-white">
              <TriangleAlert className="size-4" aria-hidden="true" /> Foto reprovada
            </p>
            {p.resultado?.motivo && <p className="text-base font-semibold">{p.resultado.motivo}</p>}
            {p.resultado && p.resultado.dicas.length > 0 && (
              <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
                {p.resultado.dicas.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
            <Button className="min-h-14 w-full text-base" onClick={p.onTirarDeNovo}>
              <RotateCcw className="size-5" aria-hidden="true" /> Tirar de novo
            </Button>
            {p.podeUsarAssimMesmo && (
              <Button variant="outline" className="min-h-12 w-full" onClick={p.onUsarAssimMesmo}>
                Usar assim mesmo
              </Button>
            )}
          </div>
        ) : (
          <>
            <p className="line-clamp-2 min-h-10 text-center text-sm text-white/90">
              {p.foto.instrucao}
            </p>
            <div className="grid grid-cols-[2.75rem_1fr_2.75rem] items-center">
              {p.lanterna != null && p.modo === 'ao_vivo' ? (
                <button
                  type="button"
                  aria-label={p.lanterna ? 'Desligar lanterna' : 'Ligar lanterna'}
                  aria-pressed={p.lanterna}
                  onClick={p.onLanterna}
                  className="flex size-11 items-center justify-center rounded-full bg-white/15"
                >
                  {p.lanterna ? (
                    <Flashlight className="size-5" />
                  ) : (
                    <FlashlightOff className="size-5" />
                  )}
                </button>
              ) : (
                <span />
              )}
              <div className="flex justify-center">
                {p.modo === 'fallback' ? (
                  <label
                    aria-label="Tirar foto"
                    data-alvo="captura"
                    className={cn(
                      'flex size-18 cursor-pointer items-center justify-center rounded-full border-4 border-white bg-white/25',
                      ocupado && 'pointer-events-none opacity-50',
                    )}
                  >
                    <span className="size-13 rounded-full bg-white" />
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      disabled={ocupado}
                      onChange={(e) => {
                        p.onArquivo(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                ) : (
                  <button
                    type="button"
                    aria-label="Tirar foto"
                    data-alvo="captura"
                    disabled={ocupado || p.modo !== 'ao_vivo'}
                    onClick={p.onCapturar}
                    className="flex size-18 items-center justify-center rounded-full border-4 border-white bg-white/25 active:scale-95 disabled:opacity-50"
                  >
                    <span className="size-13 rounded-full bg-white" />
                  </button>
                )}
              </div>
              <span />
            </div>
          </>
        )}
        {p.erro && (
          <p role="alert" className="text-center text-sm font-semibold text-white">
            {p.erro}
          </p>
        )}
        <ul aria-label="Fotos" className="flex gap-2 overflow-x-auto">
          {p.miniaturas.map((m, i) => {
            const s = statusMiniatura(m.foto);
            return (
              <li key={m.posicao} className="shrink-0">
                <button
                  type="button"
                  aria-label={`${m.rotulo}: ${TEXTO_STATUS[s]}${m.foto ? '. Tocar para refazer' : ''}`}
                  aria-current={i === p.indice ? 'step' : undefined}
                  disabled={analisando}
                  onClick={() => p.onAbrir(i)}
                  className={cn(
                    'relative flex size-12 items-center justify-center overflow-visible rounded-lg bg-white/15 text-xs font-bold',
                    i === p.indice && 'ring-2 ring-white',
                  )}
                >
                  <UrlDaFoto foto={m.foto}>
                    {(url) =>
                      url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- blob: local
                        <img src={url} alt="" className="size-full rounded-lg object-cover" />
                      ) : (
                        <span className="tabular-nums">{i + 1}</span>
                      )
                    }
                  </UrlDaFoto>
                  {s !== 'vazia' && (
                    <span
                      aria-hidden="true"
                      className={cn(
                        'absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full text-white',
                        COR_STATUS[s],
                      )}
                    >
                      {ICONE_STATUS[s]}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </footer>
      <div role="status" aria-live="polite" className="sr-only">
        {status}
      </div>
    </div>
  );
}

export interface ResultadoCamera {
  fotos: Record<string, FotoCapturada>;
  reprovadas: number;
}

export interface CameraChecklistProps {
  fotos: FotoExigida[];
  veiculoId: string;
  inicial?: Record<string, FotoCapturada>;
  indiceInicial?: number;
  onFechar: (r: ResultadoCamera) => void;
  onConcluir: (r: ResultadoCamera) => void;
  /** Teste: troca a chamada de rede. */
  preValidar?: typeof preValidarNoNavegador;
}

const pararStream = (s: MediaStream | null) => s?.getTracks().forEach((t) => t.stop());

export function CameraChecklist({
  fotos,
  veiculoId,
  inicial,
  indiceInicial,
  onFechar,
  onConcluir,
  preValidar = preValidarNoNavegador,
}: CameraChecklistProps) {
  const posicoes = useMemo(() => fotos.map((f) => f.posicao), [fotos]);
  const [estado, despachar] = useReducer(reduzirCaptura, undefined, () =>
    iniciarCaptura(posicoes, inicial, indiceInicial),
  );
  const [modo, setModo] = useState<ModoCamera>('iniciando');
  const [lanterna, setLanterna] = useState<boolean | null>(null);
  const [congelando, setCongelando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const geo = useRef<{ latitude: number; longitude: number } | null>(null);
  const concluido = useRef(false);

  // uma stream para o modal inteiro; fecha ao sair
  useEffect(() => {
    let cancelado = false;
    void lerGeo().then((g) => {
      geo.current = g;
    });
    const anterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const abrir = suportaCameraAoVivo()
      ? navigator.mediaDevices.getUserMedia(RESTRICOES_CAMERA)
      : Promise.reject(new Error('sem getUserMedia'));
    abrir
      .then((s) => {
        if (cancelado) return pararStream(s);
        stream.current = s;
        const caps = s.getVideoTracks()[0]?.getCapabilities?.() as { torch?: boolean } | undefined;
        if (caps?.torch) setLanterna(false);
        setModo('ao_vivo');
      })
      .catch(() => !cancelado && setModo('fallback'));
    return () => {
      cancelado = true;
      document.body.style.overflow = anterior;
      pararStream(stream.current);
      stream.current = null;
    };
  }, []);

  useEffect(() => {
    if (modo === 'ao_vivo' && video.current && stream.current) {
      video.current.srcObject = stream.current;
      void video.current.play().catch(() => undefined);
    }
  }, [modo]);

  useEffect(() => {
    if (estado.fase === 'camera') void video.current?.play().catch(() => undefined);
    if (estado.fase === 'aprovada') {
      navigator.vibrate?.(60);
      const t = setTimeout(() => despachar({ tipo: 'avancar' }), ESPERA_APROVADA_MS);
      return () => clearTimeout(t);
    }
    if (estado.fase === 'indefinida') {
      const t = setTimeout(() => despachar({ tipo: 'avancar' }), ESPERA_INDEFINIDA_MS);
      return () => clearTimeout(t);
    }
  }, [estado.fase, estado.indice]);

  useEffect(() => {
    if (estado.fase !== 'concluida' || concluido.current) return;
    concluido.current = true;
    onConcluir({ fotos: estado.fotos, reprovadas: estado.reprovadas });
  }, [estado.fase, estado.fotos, estado.reprovadas, onConcluir]);

  async function processar(fonte: CanvasImageSource, largura: number, altura: number) {
    setErro(null);
    setCongelando(true);
    try {
      const posicao = posicaoAtual(estado);
      const exigida = fotos[estado.indice];
      const blob = await comprimir(fonte, largura, altura);
      const foto = await prepararFoto(blob, posicao, new Date(), geo.current);
      despachar({ tipo: 'capturou', foto });
      setCongelando(false);
      const resultado = await preValidar({
        blob,
        posicao,
        fotoExigidaId: exigida?.id ?? null,
        veiculoId,
      });
      despachar({ tipo: 'analisou', sha256: foto.sha256, resultado });
    } catch (e) {
      setCongelando(false);
      setErro((e as Error).message || 'Não foi possível processar a foto. Tire de novo.');
      void video.current?.play().catch(() => undefined);
    }
  }

  function capturar() {
    const v = video.current;
    if (!v || !v.videoWidth || congelando || estado.fase !== 'camera') return;
    v.pause(); // congela na hora, sem tela branca
    void processar(v, v.videoWidth, v.videoHeight);
  }

  async function doArquivo(arquivo: File | undefined) {
    if (!arquivo || congelando || estado.fase !== 'camera') return;
    try {
      const bitmap = await createImageBitmap(arquivo);
      await processar(bitmap, bitmap.width, bitmap.height);
      bitmap.close();
    } catch {
      setErro('Não foi possível ler a foto. Tire de novo.');
    }
  }

  async function alternarLanterna() {
    const track = stream.current?.getVideoTracks()[0];
    if (!track || lanterna == null) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !lanterna } as MediaTrackConstraintSet] });
      setLanterna(!lanterna);
    } catch {
      setLanterna(null);
    }
  }

  const previaUrl = useMemo(
    () => (estado.previa ? URL.createObjectURL(estado.previa.blob) : null),
    [estado.previa],
  );
  useEffect(() => () => void (previaUrl && URL.revokeObjectURL(previaUrl)), [previaUrl]);

  const indice = Math.min(estado.indice, fotos.length - 1);
  return (
    <TelaCamera
      foto={fotos[indice]!}
      indice={indice}
      total={fotos.length}
      feitas={posicoes.filter((p) => estado.fotos[p]).length}
      fase={estado.fase}
      congelando={congelando}
      modo={modo}
      resultado={estado.resultado}
      podeUsarAssimMesmo={podeUsarAssimMesmo(estado)}
      lanterna={lanterna}
      previaUrl={previaUrl}
      erro={erro}
      miniaturas={fotos.map((f) => ({
        posicao: f.posicao,
        rotulo: f.rotulo,
        foto: estado.fotos[f.posicao],
      }))}
      video={
        <video
          ref={video}
          playsInline
          muted
          autoPlay
          aria-hidden="true"
          className={cn('absolute inset-0 size-full object-cover', modo !== 'ao_vivo' && 'hidden')}
        />
      }
      onCapturar={capturar}
      onArquivo={(a) => void doArquivo(a)}
      onTirarDeNovo={() => despachar({ tipo: 'tirar_de_novo' })}
      onUsarAssimMesmo={() => despachar({ tipo: 'usar_assim_mesmo' })}
      onLanterna={() => void alternarLanterna()}
      onAbrir={(i) => despachar({ tipo: 'abrir', indice: i })}
      onFechar={() => onFechar({ fotos: estado.fotos, reprovadas: estado.reprovadas })}
    />
  );
}
