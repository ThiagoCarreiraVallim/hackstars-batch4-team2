'use client';

// Conexão do número do agente de WhatsApp. Fala só com /api/whatsapp/* (servidor); a apikey
// da Evolution nunca chega aqui. Atualiza o status a cada poucos segundos.
import { Button, StatusBadge, type Tom } from '@frota/ui';
import { useCallback, useEffect, useState } from 'react';
import type { EstadoConexao, QrCode, StatusWhatsapp } from '@/lib/whatsapp/adaptador';

export const INTERVALO_STATUS_MS = 3_000;

const ESTADOS: Record<EstadoConexao, { rotulo: string; tom: Tom }> = {
  desconectado: { rotulo: 'Desconectado', tom: 'critico' },
  aguardando_leitura: { rotulo: 'Aguardando leitura do QR', tom: 'atencao' },
  conectado: { rotulo: 'Conectado', tom: 'sucesso' },
};

interface Props {
  inicial: StatusWhatsapp | null;
  erroInicial?: string | null;
  /** Para teste: QR já gerado. */
  qrInicial?: QrCode | null;
  agora?: () => number;
}

async function chamar(acao: 'status' | 'conectar' | 'desconectar') {
  const r = await fetch(`/api/whatsapp/${acao}`, {
    method: acao === 'status' ? 'GET' : 'POST',
    cache: 'no-store',
  });
  const corpo = (await r.json().catch(() => ({}))) as {
    status?: StatusWhatsapp;
    qr?: QrCode;
    erro?: string;
  };
  if (!r.ok) throw new Error(corpo.erro ?? `Falha (${r.status})`);
  return corpo;
}

export function segundosRestantes(qr: QrCode | null, agora: number): number {
  if (!qr) return 0;
  return Math.max(0, Math.ceil((new Date(qr.expiraEm).getTime() - agora) / 1000));
}

export function WhatsappConexao({
  inicial,
  erroInicial = null,
  qrInicial = null,
  agora = Date.now,
}: Props) {
  const [status, setStatus] = useState<StatusWhatsapp | null>(inicial);
  const [qr, setQr] = useState<QrCode | null>(qrInicial);
  const [erro, setErro] = useState<string | null>(erroInicial);
  const [ocupado, setOcupado] = useState(false);
  const [relogio, setRelogio] = useState(() => agora());

  const atualizar = useCallback(async () => {
    try {
      const { status: s } = await chamar('status');
      if (s) {
        setStatus(s);
        if (s.estado === 'conectado') setQr(null);
      }
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setRelogio(agora());
      void atualizar();
    }, INTERVALO_STATUS_MS);
    return () => clearInterval(id);
  }, [atualizar, agora]);

  // contagem regressiva do QR a cada segundo
  useEffect(() => {
    if (!qr) return;
    const id = setInterval(() => setRelogio(agora()), 1_000);
    return () => clearInterval(id);
  }, [qr, agora]);

  async function executar(acao: 'conectar' | 'desconectar') {
    setOcupado(true);
    try {
      const r = await chamar(acao);
      if (r.status) setStatus(r.status);
      setQr(acao === 'conectar' ? (r.qr ?? null) : null);
      setRelogio(agora());
      setErro(null);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const estado = status?.estado ?? 'desconectado';
  const restante = segundosRestantes(qr, relogio);
  const expirado = !!qr && restante === 0;
  const info = ESTADOS[estado];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3" aria-live="polite">
        <span className="text-sm font-semibold text-muted-foreground">Status da instância</span>
        <StatusBadge tom={info.tom}>{info.rotulo}</StatusBadge>
        {status && (
          <span className="text-sm text-muted-foreground">
            {status.instancia} · modo{' '}
            {status.modo === 'mock' ? 'demonstração (mock)' : 'Evolution API'}
          </span>
        )}
      </div>

      {erro && (
        <p
          role="alert"
          className="rounded-lg bg-critico-suave px-4 py-3 text-sm font-semibold text-critico"
        >
          {erro}
        </p>
      )}

      {estado === 'conectado' ? (
        <div className="flex flex-col gap-4 rounded-xl border border-border p-5">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-sm text-muted-foreground">Número</dt>
              <dd className="text-lg font-bold text-ink">{status?.numero ?? 'não informado'}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted-foreground">Nome no WhatsApp</dt>
              <dd className="text-lg font-bold text-ink">{status?.nome ?? 'não informado'}</dd>
            </div>
          </dl>
          <p className="text-sm text-muted-foreground">
            O agente já pode enviar avisos de checklist e receber chamados por este número.
          </p>
          <Button
            variant="outline"
            className="w-fit"
            disabled={ocupado}
            onClick={() => executar('desconectar')}
          >
            Desconectar
          </Button>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-[280px_1fr]">
          <div className="flex aspect-square w-full max-w-[280px] items-center justify-center rounded-xl border border-border bg-white p-3">
            {qr && !expirado ? (
              // eslint-disable-next-line @next/next/no-img-element -- data URL base64 da Evolution
              <img
                src={qr.imagem}
                alt="QR code para conectar o WhatsApp do agente"
                className="size-full"
              />
            ) : (
              <p className="px-4 text-center text-sm text-muted-foreground">
                {expirado
                  ? 'O QR code expirou. Gere um novo.'
                  : 'Gere o QR code para conectar o número.'}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-4">
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
              <li>Abra o WhatsApp no celular do número do agente.</li>
              <li>
                Toque em <strong>Mais opções (⋮)</strong> ou <strong>Configurações</strong> e depois
                em <strong>Aparelhos conectados</strong>.
              </li>
              <li>
                Toque em <strong>Conectar aparelho</strong> e aponte a câmera para o QR code.
              </li>
            </ol>
            {qr && !expirado && (
              <p className="text-sm text-muted-foreground" aria-live="polite">
                O QR code vale por mais{' '}
                <strong className="text-ink tabular-nums">{restante} s</strong>. O status atualiza
                sozinho.
              </p>
            )}
            <Button className="w-fit" disabled={ocupado} onClick={() => executar('conectar')}>
              {qr ? 'Gerar novo QR code' : 'Gerar QR code'}
            </Button>
            {estado === 'aguardando_leitura' && (
              <Button
                variant="outline"
                className="w-fit"
                disabled={ocupado}
                onClick={() => executar('desconectar')}
              >
                Cancelar e desconectar
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
