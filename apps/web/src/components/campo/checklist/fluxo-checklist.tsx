'use client';

// Fluxo do checklist semanal no celular, numa página só com passos: entrada (situação C2) →
// fotos guiadas → hodômetro → perguntas → revisar e enviar → resultado com a validação da IA.
import { Button, Card, CardContent, Input, Label } from '@frota/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { acaoEscolherKm, acaoRefazerFoto, acaoValidacao } from '@/lib/campo/checklist/acoes';
import type { ModeloCampo, VeiculoCampo } from '@/lib/campo/checklist/api';
import type { ResultadoEnvio } from '@/lib/campo/checklist/envio';
import {
  alternarItem,
  formDoEnvio,
  novoRascunho,
  protocoloDoChamado,
  validarKm,
  validarRascunho,
  type ErroRascunho,
  type FotoCapturada,
  type Rascunho,
} from '@/lib/campo/checklist/rascunho';
import { resumoFotos, statusMiniatura } from '@/lib/campo/checklist/captura';
import { hora, type SituacaoSemana } from '@/lib/campo/checklist/semana';
import {
  INTERVALO_VALIDACAO_MS,
  continuarPolling,
  validacaoPendente,
  type Validacao,
} from '@/lib/campo/checklist/validacao';
import { CameraChecklist, type ResultadoCamera } from './camera-checklist';
import { Perguntas } from './perguntas';
import { ResultadoValidacao } from './resultado-validacao';
import { SituacaoChecklist } from './situacao-checklist';

export interface FluxoChecklistProps {
  veiculo: VeiculoCampo;
  modelo: ModeloCampo;
  situacao: SituacaoSemana;
  agora: Date;
  condutorId: string | null;
}

type Passo = 'entrada' | 'fotos' | 'km' | 'perguntas' | 'revisar' | 'resultado';
export type Enviado = Extract<ResultadoEnvio, { ok: true }>;

export const ERRO_REDE = 'Não foi possível falar com o servidor. Tente de novo.';

const porCampo = (erros: ErroRascunho[]) =>
  Object.fromEntries(erros.map((e) => [e.campo, e.mensagem]));

export function AlertaCritico({ texto, onTentar }: { texto: string; onTentar?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-xl border border-critico bg-critico-suave p-3 text-sm text-critico"
    >
      <p>{texto}</p>
      {onTentar && (
        <Button variant="outline" onClick={onTentar}>
          Tentar de novo
        </Button>
      )}
    </div>
  );
}

function Miniatura({ foto }: { foto: FotoCapturada | undefined }) {
  const url = useMemo(() => (foto ? URL.createObjectURL(foto.blob) : null), [foto]);
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  if (!foto || !url) return <span className="block aspect-[4/3] rounded-md bg-muted" />;
  // eslint-disable-next-line @next/next/no-img-element -- blob: local, sem otimização
  return <img src={url} alt="" className="aspect-[4/3] w-full rounded-md object-cover" />;
}

const ROTULO_STATUS = {
  aprovada: 'aprovada',
  atencao: 'gestão confere',
  conferir: 'conferir depois',
  vazia: 'falta',
} as const;

export interface EtapaFotosProps {
  rascunho: Rascunho;
  modelo: ModeloCampo;
  veiculoId: string;
  cameraAberta: boolean;
  indiceInicial: number;
  onAbrir: (indice: number) => void;
  onCamera: (r: ResultadoCamera, concluiu: boolean) => void;
  onSeguir: () => void;
  onVoltar: () => void;
}

/** Passo das fotos: resumo e miniaturas; a câmera abre em tela cheia por cima. */
export function EtapaFotos({
  rascunho,
  modelo,
  veiculoId,
  cameraAberta,
  indiceInicial,
  onAbrir,
  onCamera,
  onSeguir,
  onVoltar,
}: EtapaFotosProps) {
  const faltando = modelo.fotos.findIndex((f) => !rascunho.fotos[f.posicao]);
  const completas = faltando < 0;
  const algumaTirada = modelo.fotos.some((f) => rascunho.fotos[f.posicao]);
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-bold text-ink">Fotos do veículo</h2>
      <p className="text-sm text-muted-foreground">
        A câmera abre na tela toda. Cada foto é conferida na hora.
      </p>
      <ul className="grid grid-cols-3 gap-2" aria-label="Fotos">
        {modelo.fotos.map((f, i) => (
          <li key={f.posicao}>
            <button
              type="button"
              className="flex w-full flex-col gap-1 text-left"
              aria-label={`${f.rotulo}: ${ROTULO_STATUS[statusMiniatura(rascunho.fotos[f.posicao])]}`}
              onClick={() => onAbrir(i)}
            >
              <Miniatura foto={rascunho.fotos[f.posicao]} />
              <span className="text-xs text-muted-foreground">{f.rotulo}</span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className="font-semibold text-ink">
        {resumoFotos(rascunho.fotos, modelo)}
      </p>
      {completas ? (
        <Button className="min-h-14 w-full text-base" onClick={onSeguir}>
          Continuar
        </Button>
      ) : (
        <Button className="min-h-14 w-full text-base" onClick={() => onAbrir(faltando)}>
          {algumaTirada ? 'Continuar fotos' : 'Tirar fotos'}
        </Button>
      )}
      <Button variant="outline" onClick={onVoltar}>
        Voltar
      </Button>
      {cameraAberta && (
        <CameraChecklist
          fotos={modelo.fotos}
          veiculoId={veiculoId}
          inicial={rascunho.fotos}
          indiceInicial={indiceInicial}
          onFechar={(r) => onCamera(r, false)}
          onConcluir={(r) => onCamera(r, true)}
        />
      )}
    </div>
  );
}

export interface RevisarProps {
  rascunho: Rascunho;
  modelo: ModeloCampo;
  erros: ErroRascunho[];
  enviando: boolean;
  erroEnvio: string | null;
  onEnviar: () => void;
  onVoltar: () => void;
}

export function Revisar({
  rascunho,
  modelo,
  erros,
  enviando,
  erroEnvio,
  onEnviar,
  onVoltar,
}: RevisarProps) {
  const respondidas = modelo.perguntas.filter((p) => rascunho.respostas[p.codigo]);
  const nok = modelo.itens.filter((i) => rascunho.itensNok.includes(i.codigo));
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-bold text-ink">Revisar e enviar</h2>
      <Card>
        <CardContent className="flex flex-col gap-3 text-sm">
          <ul className="grid grid-cols-3 gap-2" aria-label="Fotos">
            {modelo.fotos.map((f) => (
              <li key={f.posicao} className="flex flex-col gap-1">
                <Miniatura foto={rascunho.fotos[f.posicao]} />
                <span className="text-xs text-muted-foreground">
                  {f.rotulo}
                  {rascunho.fotos[f.posicao] &&
                    ` · ${ROTULO_STATUS[statusMiniatura(rascunho.fotos[f.posicao])]}`}
                </span>
              </li>
            ))}
          </ul>
          <p className="font-semibold text-ink">{resumoFotos(rascunho.fotos, modelo)}</p>
          <p>
            <span className="text-muted-foreground">Hodômetro: </span>
            <strong className="tabular-nums">
              {Number(rascunho.km || 0).toLocaleString('pt-BR')} km
            </strong>
          </p>
          <ul className="flex flex-col gap-1">
            {respondidas.map((p) => (
              <li key={p.codigo} className="flex justify-between gap-2">
                <span className="text-muted-foreground">{p.rotulo}</span>
                <strong>{rascunho.respostas[p.codigo] === 'sim' ? 'Sim' : 'Não'}</strong>
              </li>
            ))}
          </ul>
          <p>
            <span className="text-muted-foreground">Itens com problema: </span>
            {nok.length ? nok.map((i) => i.rotulo).join(', ') : 'nenhum'}
          </p>
        </CardContent>
      </Card>
      {erros.length > 0 && (
        <ul role="alert" className="flex flex-col gap-1 text-sm text-critico">
          {erros.map((e) => (
            <li key={e.campo}>{e.mensagem}</li>
          ))}
        </ul>
      )}
      {erroEnvio && <AlertaCritico texto={erroEnvio} onTentar={enviando ? undefined : onEnviar} />}
      <Button className="min-h-14 w-full text-base" disabled={enviando} onClick={onEnviar}>
        {enviando ? 'Enviando…' : 'Enviar checklist'}
      </Button>
      <Button variant="outline" disabled={enviando} onClick={onVoltar}>
        Voltar
      </Button>
    </div>
  );
}

export interface ResultadoProps {
  enviado: Enviado;
  rascunho: Rascunho;
  modelo: ModeloCampo;
  /** Validação inicial (teste); padrão: tudo pendente. */
  validacaoInicial?: Validacao;
}

export function Resultado({ enviado, rascunho, modelo, validacaoInicial }: ResultadoProps) {
  const posicoes = useMemo(() => Object.keys(rascunho.fotos), [rascunho.fotos]);
  const rotulos = useMemo(
    () => Object.fromEntries(modelo.fotos.map((f) => [f.posicao, f.rotulo])),
    [modelo.fotos],
  );
  const [validacao, setValidacao] = useState<Validacao>(
    () => validacaoInicial ?? validacaoPendente(enviado.id, posicoes),
  );
  const [esgotado, setEsgotado] = useState(false);
  const [rodada, setRodada] = useState(0);
  const [refazendo, setRefazendo] = useState<string | null>(null);
  const [enviandoRefeita, setEnviandoRefeita] = useState(false);
  const [kmEscolhido, setKmEscolhido] = useState<number | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const inicio = useRef(0);

  useEffect(() => {
    inicio.current = Date.now();
    let parar = false;
    let timer: ReturnType<typeof setTimeout>;
    const ciclo = async () => {
      const r = await acaoValidacao(enviado.id, posicoes).catch(() => ({ ok: false as const }));
      if (parar) return;
      const v = r.ok ? r.validacao : null;
      if (v) setValidacao(v);
      if (v && !continuarPolling(v, inicio.current, Date.now())) {
        if (v.fotos.some((f) => f.situacao === 'pendente')) setEsgotado(true);
        return;
      }
      if (Date.now() - inicio.current >= 90_000) return setEsgotado(true);
      timer = setTimeout(ciclo, INTERVALO_VALIDACAO_MS);
    };
    timer = setTimeout(ciclo, INTERVALO_VALIDACAO_MS);
    return () => {
      parar = true;
      clearTimeout(timer);
    };
  }, [enviado.id, posicoes, rodada]);

  async function enviarRefeita(foto: FotoCapturada) {
    setEnviandoRefeita(true);
    const form = new FormData();
    form.set('checklist_id', enviado.id);
    form.set('posicao', foto.posicao);
    form.set('sha256', foto.sha256);
    if (foto.validacao?.token) form.set('validacao_token', foto.validacao.token);
    form.set('arquivo', foto.blob, `${foto.posicao}.jpg`);
    const r = await acaoRefazerFoto(form).catch(() => ({
      ok: false as const,
      mensagem: ERRO_REDE,
    }));
    setEnviandoRefeita(false);
    if (!r.ok) {
      setRefazendo(null);
      return setAviso(r.mensagem);
    }
    setAviso(null);
    setRefazendo(null);
    setEsgotado(false);
    setValidacao((v) => ({
      ...v,
      fotos: v.fotos.map((f) =>
        f.posicao === foto.posicao ? { ...f, situacao: 'pendente', motivo: null } : f,
      ),
    }));
    setRodada((n) => n + 1);
  }

  async function escolherKm(km: number, fonte: 'ia' | 'condutor') {
    const r = await acaoEscolherKm(enviado.id, km, fonte).catch(() => ({
      ok: false as const,
      mensagem: ERRO_REDE,
    }));
    if (!r.ok) return setAviso(r.mensagem);
    setAviso(null);
    setKmEscolhido(km);
  }

  if (refazendo) {
    const f = modelo.fotos.find((x) => x.posicao === refazendo)!;
    return (
      <div className="flex flex-col gap-3">
        {aviso && <AlertaCritico texto={aviso} />}
        {enviandoRefeita ? (
          <p role="status" className="text-sm text-muted-foreground">
            Enviando a foto refeita de {f.rotulo}…
          </p>
        ) : (
          <CameraChecklist
            fotos={[f]}
            veiculoId={rascunho.veiculoId}
            onFechar={() => setRefazendo(null)}
            onConcluir={(r) => {
              const foto = r.fotos[f.posicao];
              if (foto) void enviarRefeita(foto);
            }}
          />
        )}
      </div>
    );
  }

  const chamados = enviado.chamados_abertos;
  const aprovacao = enviado.em_aprovacao;
  return (
    <div className="flex flex-col gap-3">
      {aprovacao ? (
        <section
          role="status"
          className="flex flex-col gap-2 rounded-2xl border-2 border-atencao bg-atencao-suave p-4"
        >
          <h2 className="font-bold text-ink">Checklist em aprovação</h2>
          <p className="text-sm text-ink">
            O checklist foi enviado fora do prazo às {hora(new Date(aprovacao.enviado_em))}. A
            aprovação leva até 10 minutos (até {hora(new Date(aprovacao.aprovacao_ate))}). Assim que
            aprovado, tudo é liberado.
          </p>
        </section>
      ) : (
        <Card className="border-ok">
          <CardContent>
            <p className="font-semibold text-ok">
              Checklist enviado e registrado na ficha do veículo.
            </p>
          </CardContent>
        </Card>
      )}
      {chamados.length > 0 && (
        <p className="rounded-lg bg-atencao-suave p-3 text-sm text-atencao">
          Abri automaticamente {chamados.length} chamado(s):{' '}
          {chamados.map((c) => `${protocoloDoChamado(c)} (${c.categoria})`).join(', ')}.
        </p>
      )}
      {aviso && <AlertaCritico texto={aviso} />}
      <ResultadoValidacao
        validacao={validacao}
        rotulos={rotulos}
        esgotado={esgotado}
        kmDigitado={Number(rascunho.km)}
        kmEscolhido={kmEscolhido}
        onRefazer={setRefazendo}
        onEscolherKm={escolherKm}
      />
      <p className="text-center text-xs text-muted-foreground">
        Fotos com código de integridade (SHA-256) · registrado na auditoria
      </p>
    </div>
  );
}

export function FluxoChecklist({
  veiculo,
  modelo,
  situacao,
  agora,
  condutorId,
}: FluxoChecklistProps) {
  const [passo, setPasso] = useState<Passo>('entrada');
  const [rascunho, setRascunho] = useState<Rascunho>(() => novoRascunho(veiculo.id));
  const [indiceFoto, setIndiceFoto] = useState(0);
  const [cameraAberta, setCameraAberta] = useState(false);
  const [erros, setErros] = useState<ErroRascunho[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState<string | null>(null);
  const [enviado, setEnviado] = useState<Enviado | null>(null);
  const fotos = modelo.fotos;
  const mapa = porCampo(erros);
  const atualizar = (mudar: (r: Rascunho) => Rascunho) => setRascunho(mudar);

  const comecar = () => {
    setRascunho(novoRascunho(veiculo.id));
    setIndiceFoto(0);
    setErros([]);
    setPasso(fotos.length ? 'fotos' : 'km');
    // a câmera já abre em tela cheia na primeira foto
    setCameraAberta(fotos.length > 0);
  };

  async function enviar() {
    const e = validarRascunho(rascunho, modelo, veiculo.kmAtual);
    setErros(e);
    if (e.length) return;
    setEnviando(true);
    setErroEnvio(null);
    try {
      // mesmo rascunho = mesma Idempotency-Key: reenviar não duplica
      const res = await fetch('/campo/checklist/enviar', {
        method: 'POST',
        body: formDoEnvio(rascunho, modelo),
      });
      const r = (await res.json()) as ResultadoEnvio;
      if (r.ok) {
        setEnviado(r);
        setPasso('resultado');
      } else {
        setErroEnvio(r.mensagem);
        if (r.erros) setErros(r.erros);
      }
    } catch {
      setErroEnvio(ERRO_REDE);
    } finally {
      setEnviando(false);
    }
  }

  if (passo === 'resultado' && enviado)
    return <Resultado enviado={enviado} rascunho={rascunho} modelo={modelo} />;
  if (passo === 'revisar')
    return (
      <Revisar
        rascunho={rascunho}
        modelo={modelo}
        erros={erros}
        enviando={enviando}
        erroEnvio={erroEnvio}
        onEnviar={enviar}
        onVoltar={() => setPasso('perguntas')}
      />
    );

  if (passo === 'fotos') {
    return (
      <EtapaFotos
        rascunho={rascunho}
        modelo={modelo}
        veiculoId={veiculo.id}
        cameraAberta={cameraAberta}
        indiceInicial={indiceFoto}
        onAbrir={(i) => {
          setIndiceFoto(i);
          setCameraAberta(true);
        }}
        onCamera={(r, concluiu) => {
          atualizar((x) => ({
            ...x,
            fotos: r.fotos,
            preValidacoesReprovadas: x.preValidacoesReprovadas + r.reprovadas,
          }));
          setCameraAberta(false);
          if (concluiu) setPasso('km');
        }}
        onSeguir={() => setPasso('km')}
        onVoltar={() => setPasso('entrada')}
      />
    );
  }

  if (passo === 'km') {
    const seguir = () => {
      const e = validarKm(rascunho.km, veiculo.kmAtual);
      setErros(e ? [{ campo: 'km', mensagem: e }] : []);
      if (!e) setPasso(modelo.perguntas.length || modelo.itens.length ? 'perguntas' : 'revisar');
    };
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-ink">Hodômetro</h2>
        {fotos.length > 0 && (
          <p role="status" className="rounded-lg bg-ok-suave p-3 text-sm font-semibold text-ink">
            {resumoFotos(rascunho.fotos, modelo)}
          </p>
        )}
        <div className="flex flex-col gap-1">
          <Label htmlFor="km">Hodômetro (km)</Label>
          <Input
            id="km"
            inputMode="numeric"
            pattern="[0-9]*"
            required
            className="h-11 text-base tabular-nums"
            value={rascunho.km}
            aria-invalid={Boolean(mapa.km)}
            aria-describedby="km-dica"
            onChange={(e) => atualizar((r) => ({ ...r, km: e.target.value.replace(/\D/g, '') }))}
          />
          <p id="km-dica" className="text-xs text-muted-foreground">
            Último registrado: {veiculo.kmAtual.toLocaleString('pt-BR')} km
          </p>
          {mapa.km && (
            <p role="alert" className="text-sm text-critico">
              {mapa.km}
            </p>
          )}
        </div>
        <Button className="min-h-14 w-full text-base" onClick={seguir}>
          Continuar
        </Button>
        <Button
          variant="outline"
          onClick={() => (fotos.length ? setPasso('fotos') : setPasso('entrada'))}
        >
          Voltar
        </Button>
      </div>
    );
  }

  if (passo === 'perguntas') {
    const seguir = () => {
      const e = validarRascunho(rascunho, modelo, veiculo.kmAtual).filter((x) =>
        x.campo.startsWith('pergunta_'),
      );
      setErros(e);
      if (!e.length) setPasso('revisar');
    };
    return (
      <div className="flex flex-col gap-3">
        <h2 className="text-lg font-bold text-ink">Perguntas da semana</h2>
        <Perguntas
          perguntas={modelo.perguntas}
          itens={modelo.itens}
          respostas={rascunho.respostas}
          itensNok={rascunho.itensNok}
          erros={mapa}
          onResponder={(codigo, valor) =>
            atualizar((r) => ({ ...r, respostas: { ...r.respostas, [codigo]: valor } }))
          }
          onAlternarItem={(codigo) =>
            atualizar((r) => ({ ...r, itensNok: alternarItem(r.itensNok, codigo) }))
          }
        />
        <Button className="min-h-14 w-full text-base" onClick={seguir}>
          Revisar
        </Button>
        <Button variant="outline" onClick={() => setPasso('km')}>
          Voltar
        </Button>
      </div>
    );
  }

  const acao =
    situacao.status === 'em_aprovacao' ? (
      <Button variant="outline" onClick={() => window.location.reload()}>
        Atualizar
      </Button>
    ) : (
      <Button
        variant={situacao.status === 'entregue' ? 'ghost' : 'default'}
        className="min-h-14 w-full text-base"
        onClick={comecar}
      >
        {situacao.status === 'bloqueado'
          ? 'Fazer checklist e liberar'
          : situacao.status === 'entregue'
            ? 'Fazer outro checklist'
            : 'Fazer checklist agora'}
      </Button>
    );
  return (
    <SituacaoChecklist situacao={situacao} agora={agora} condutorId={condutorId} acao={acao} />
  );
}
