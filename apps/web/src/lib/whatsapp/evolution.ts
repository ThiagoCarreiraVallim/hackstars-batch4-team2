// Adaptador REAL da Evolution API v2 (doc.evolution-api.com). Autenticação pelo header
// `apikey` (só no servidor). Endpoints:
//   GET    /instance/connectionState/{instance} → { instance: { state: open|connecting|close } }
//   GET    /instance/connect/{instance}         → { base64, code, pairingCode, count }
//   GET    /instance/fetchInstances?instanceName={instance} → número (ownerJid) e nome
//   DELETE /instance/logout/{instance}
// Respostas validadas com zod antes de usar (R7).
import { z } from 'zod';
import {
  QR_VALIDADE_MS,
  type AdaptadorWhatsapp,
  type QrCode,
  type StatusWhatsapp,
} from './adaptador';

export class EvolutionErro extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'EvolutionErro';
  }
}

const estadoSchema = z.object({
  instance: z.object({ state: z.string() }).passthrough(),
});

const connectSchema = z
  .object({
    base64: z.string().optional(),
    code: z.string().optional(),
    pairingCode: z.string().nullable().optional(),
    count: z.number().optional(),
  })
  .passthrough();

const instanciaSchema = z
  .object({
    name: z.string().optional(),
    ownerJid: z.string().nullable().optional(),
    profileName: z.string().nullable().optional(),
    number: z.string().nullable().optional(),
  })
  .passthrough();

/** "556699876036@s.whatsapp.net" → "+55 66 99876-0360". */
export function formatarJid(jid: string | null | undefined): string | null {
  if (!jid) return null;
  const d = jid.split('@')[0]!.split(':')[0]!.replace(/\D/g, '');
  if (d.length < 12) return d ? `+${d}` : null;
  const ddi = d.slice(0, 2);
  const ddd = d.slice(2, 4);
  const resto = d.slice(4);
  return `+${ddi} ${ddd} ${resto.slice(0, resto.length - 4)}-${resto.slice(-4)}`;
}

export interface OpcoesEvolution {
  url: string;
  apiKey: string;
  instancia: string;
  fetch?: typeof fetch;
  agora?: () => number;
}

export class AdaptadorEvolution implements AdaptadorWhatsapp {
  private readonly base: string;
  private readonly fetcher: typeof fetch;
  private readonly agora: () => number;

  constructor(private readonly opcoes: OpcoesEvolution) {
    this.base = opcoes.url.replace(/\/+$/, '');
    this.fetcher = opcoes.fetch ?? fetch;
    this.agora = opcoes.agora ?? Date.now;
  }

  private async chamar(metodo: 'GET' | 'DELETE', caminho: string): Promise<unknown> {
    let resposta: Response;
    try {
      resposta = await this.fetcher(`${this.base}${caminho}`, {
        method: metodo,
        headers: { apikey: this.opcoes.apiKey, accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new EvolutionErro(
        'Não foi possível falar com a Evolution API. Confira EVOLUTION_API_URL.',
      );
    }
    if (resposta.status === 401 || resposta.status === 403)
      throw new EvolutionErro('A Evolution API recusou a chave (apikey).', resposta.status);
    if (resposta.status === 404)
      throw new EvolutionErro(
        `Instância "${this.opcoes.instancia}" não existe na Evolution API.`,
        resposta.status,
      );
    if (!resposta.ok)
      throw new EvolutionErro(`Evolution API respondeu ${resposta.status}.`, resposta.status);
    return resposta.json().catch(() => ({}));
  }

  private get inst() {
    return encodeURIComponent(this.opcoes.instancia);
  }

  async status(): Promise<StatusWhatsapp> {
    const bruto = estadoSchema.safeParse(
      await this.chamar('GET', `/instance/connectionState/${this.inst}`),
    );
    if (!bruto.success) throw new EvolutionErro('Resposta inesperada de connectionState.');
    const state = bruto.data.instance.state;
    const base: StatusWhatsapp = {
      modo: 'evolution',
      instancia: this.opcoes.instancia,
      estado:
        state === 'open'
          ? 'conectado'
          : state === 'connecting'
            ? 'aguardando_leitura'
            : 'desconectado',
      numero: null,
      nome: null,
    };
    if (base.estado !== 'conectado') return base;
    // número e nome do perfil; se falhar, o status continua valendo
    try {
      const lista = z
        .array(instanciaSchema)
        .safeParse(await this.chamar('GET', `/instance/fetchInstances?instanceName=${this.inst}`));
      const i = lista.success ? lista.data[0] : undefined;
      return {
        ...base,
        numero: formatarJid(i?.ownerJid ?? i?.number),
        nome: i?.profileName ?? null,
      };
    } catch {
      return base;
    }
  }

  async gerarQr(): Promise<QrCode> {
    const bruto = connectSchema.safeParse(
      await this.chamar('GET', `/instance/connect/${this.inst}`),
    );
    if (!bruto.success) throw new EvolutionErro('Resposta inesperada de connect.');
    const { base64 } = bruto.data;
    if (!base64)
      throw new EvolutionErro(
        'A Evolution API não devolveu o QR (a instância pode já estar conectada). Atualize o status e tente de novo.',
      );
    const imagem = base64.startsWith('data:') ? base64 : `data:image/png;base64,${base64}`;
    return { imagem, expiraEm: new Date(this.agora() + QR_VALIDADE_MS).toISOString() };
  }

  async desconectar(): Promise<void> {
    await this.chamar('DELETE', `/instance/logout/${this.inst}`);
  }
}
