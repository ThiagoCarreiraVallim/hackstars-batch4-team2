'use client';

// Formulário do "Abrir chamado" do /campo (M4): grade de categorias, prioridade e prazo, GPS
// do navegador (com aviso se negado), foto e áudio opcionais. O envio é uma Server Action.
import { cx, buttonVariants, cn } from '@frota/ui';
import { useActionState, useEffect, useRef, useState } from 'react';
import {
  LIMITE_AUDIO_SEGUNDOS,
  TAXA_AUDIO_BPS,
  camposGps,
  extensaoAudio,
  formatarDuracao,
  pedirLocalizacao,
  suportaGravacao,
  textoGps,
  type EstadoGps,
} from '@/lib/campo-chamado';
import { ESTADO_INICIAL, listarErros, type EstadoForm } from '@/lib/estado-form';

export interface CategoriaOpcao {
  id: string;
  rotulo: string;
  /** "Prioridade alta: a gestão de frota responde em até 30 min." */
  prioridade: string;
}

export interface ChamadoCampoFormProps {
  acao: (estado: EstadoForm, form: FormData) => Promise<EstadoForm>;
  categorias: CategoriaOpcao[];
  veiculo: { placa: string; placaTexto: string; filial: string };
}

const ROTULOS = {
  categoria: 'Categoria',
  descricao: 'Descrição',
  placa: 'Veículo',
  foto: 'Foto',
  audio: 'Áudio',
};

export function ChamadoCampoForm({ acao, categorias, veiculo }: ChamadoCampoFormProps) {
  const [estado, enviar, pendente] = useActionState(acao, ESTADO_INICIAL);
  const [categoria, setCategoria] = useState(categorias[0]!.id);
  const [gps, setGps] = useState<EstadoGps>({ situacao: 'buscando' });
  const [podeGravar, setPodeGravar] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const [audio, setAudio] = useState<Blob | null>(null);
  const [erroAudio, setErroAudio] = useState<string | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const gravador = useRef<MediaRecorder | null>(null);

  // Recursos do navegador só existem depois de montar (o HTML do servidor não os conhece).
  useEffect(() => {
    pedirLocalizacao(navigator.geolocation, setGps);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- detecção única do navegador
    setPodeGravar(suportaGravacao(window));
  }, []);

  useEffect(() => {
    if (!gravando) return;
    const id = setInterval(() => {
      setSegundos((s) => {
        if (s + 1 >= LIMITE_AUDIO_SEGUNDOS) gravador.current?.stop();
        return s + 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [gravando]);

  async function alternarGravacao() {
    if (gravando) {
      gravador.current?.stop();
      return;
    }
    setErroAudio(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream, { audioBitsPerSecond: TAXA_AUDIO_BPS });
      const partes: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) partes.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setAudio(new Blob(partes, { type: rec.mimeType || 'audio/webm' }));
        setGravando(false);
      };
      gravador.current = rec;
      rec.start();
      setAudio(null);
      setSegundos(0);
      setGravando(true);
    } catch {
      setErroAudio('Não deu para usar o microfone. Escreva o que aconteceu.');
    }
  }

  const atual = categorias.find((c) => c.id === categoria) ?? categorias[0]!;
  const ocultos = camposGps(gps);
  const erros = listarErros(estado.erros, ROTULOS);

  return (
    <form
      action={(fd: FormData) => {
        if (audio) fd.set('audio', audio, `audio.${extensaoAudio(audio.type)}`);
        enviar(fd);
      }}
      className="flex flex-col gap-4"
      noValidate
    >
      <input type="hidden" name="placa" value={veiculo.placa} />
      <input type="hidden" name="categoria" value={categoria} />
      {Object.entries(ocultos).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-semibold text-ink">O que aconteceu?</legend>
        <div className="grid grid-cols-2 gap-2">
          {categorias.map((c) => {
            const on = c.id === categoria;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={on}
                onClick={() => setCategoria(c.id)}
                className={cx(
                  'min-h-13 rounded-xl px-2 text-[15px]',
                  on
                    ? 'border-2 border-primary bg-primary/5 font-bold text-ink'
                    : 'border border-border bg-white font-semibold text-foreground',
                )}
              >
                {c.rotulo}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-white px-4 py-3">
        <span className="flex flex-col">
          <span className="text-xs text-muted-foreground">Veículo</span>
          <strong className="text-[15px] text-ink">
            {veiculo.placaTexto} · {veiculo.filial}
          </strong>
        </span>
        <span
          aria-live="polite"
          className={cx(
            'text-right text-xs',
            gps.situacao === 'negado' ? 'font-semibold text-atencao' : 'text-muted-foreground',
          )}
        >
          {textoGps(gps)}
        </span>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="descricao" className="text-sm font-semibold text-ink">
          Conte em poucas palavras{podeGravar ? ' (ou grave um áudio)' : ''}
        </label>
        <textarea
          id="descricao"
          name="descricao"
          rows={3}
          maxLength={500}
          className="resize-none rounded-lg border border-border bg-white px-3 py-3 text-base"
        />
      </div>

      <div className={cx('grid gap-2', podeGravar ? 'grid-cols-2' : 'grid-cols-1')}>
        <label
          className={cn(
            buttonVariants({ variant: 'outline' }),
            'min-h-12 cursor-pointer focus-within:ring-2',
          )}
        >
          {foto ? 'Foto anexada' : 'Anexar foto'}
          <input
            type="file"
            name="foto"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => setFoto(e.target.files?.[0]?.name ?? null)}
          />
        </label>
        {podeGravar && (
          <button
            type="button"
            aria-pressed={gravando}
            onClick={alternarGravacao}
            className={cn(
              buttonVariants({ variant: gravando ? 'default' : 'outline' }),
              'min-h-12',
            )}
          >
            {gravando
              ? `Parar · ${formatarDuracao(segundos)}`
              : audio
                ? `Áudio de ${formatarDuracao(segundos)} · gravar de novo`
                : 'Gravar áudio'}
          </button>
        )}
      </div>
      {erroAudio && (
        <p role="alert" className="text-sm text-critico">
          {erroAudio}
        </p>
      )}

      <p className="rounded-xl bg-atencao-suave px-4 py-3 text-sm text-foreground">
        {atual.prioridade}
      </p>

      {estado.ok === false && (
        <div role="alert" className="rounded-lg bg-critico-suave p-3 text-sm text-critico">
          <p className="font-semibold">{estado.mensagem}</p>
          {erros.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {erros.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <button
        type="submit"
        disabled={pendente || gravando}
        className={cn(buttonVariants(), 'min-h-14 w-full text-base disabled:opacity-60')}
      >
        {pendente ? 'Enviando...' : 'Enviar chamado'}
      </button>
    </form>
  );
}
