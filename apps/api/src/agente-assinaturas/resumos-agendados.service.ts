// Tick dos resumos agendados (#104), no padrão do tick do checklist semanal: roda dentro da
// API a cada RESUMOS_TICK_INTERVALO_S (vazio = o mesmo CHECKLIST_TICK_INTERVALO_S; 0 =
// desligado) ou por agendamento externo (`pnpm resumos:tick`). Para cada assinatura ativa de
// quem tem consentimento e telefone, se chegou a hora (relógio de Cuiabá), reserva o envio
// (UPDATE condicional em `ultimo_envio_em`: o mesmo período nunca sai duas vezes, nem com dois
// ticks ao mesmo tempo) e manda ao agente em `POST /resumos`. Falha do agente desfaz a reserva.
import { idEventoResumo, periodoDoResumo, resumoDevido, tiposResumoDoPapel } from '@frota/domain';
import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Config } from '../config/config';
import { AuditoriaService } from '../core/auditoria.service';
import { AgenteClient, AgenteErro, type ResumoAgendado } from '../lib/agente.client';
import {
  AgenteAssinaturasRepositorio,
  type AssinaturaParaEnvio,
} from './agente-assinaturas.repositorio';

export const AGENTE_RESUMOS = Symbol('AGENTE_RESUMOS');
export type AgenteResumos = Pick<AgenteClient, 'configurado' | 'enviarResumos'>;
export const criarAgenteResumos = (c: Config): AgenteResumos =>
  new AgenteClient({ url: c.AGENTE_URL, notificacaoToken: c.AGENTE_NOTIFICACAO_TOKEN });

export const OPCOES_RESUMOS = Symbol('OPCOES_RESUMOS');
export interface OpcoesResumos {
  /** Segundos entre ticks dentro da API; 0 = desligado. */
  tickIntervaloS: number;
}
export const opcoesResumos = (c: Config): OpcoesResumos => ({
  tickIntervaloS: c.RESUMOS_TICK_INTERVALO_S ?? c.CHECKLIST_TICK_INTERVALO_S,
});

/** Itens por chamada ao agente (o `/resumos` aceita até 1000). */
export const LOTE_RESUMOS = 200;

export interface ResumoTickResumos {
  enviados: number;
  /** Reservas desfeitas porque o agente não aceitou (o próximo tick tenta de novo). */
  falhas: number;
}

/** `usuarios.telefone` (dígitos do Logto) em E.164; null se não parece um celular. */
export function telefoneE164(telefone: string): string | null {
  const digitos = telefone.replace(/\D/g, '');
  return /^\d{10,15}$/.test(digitos) ? `+${digitos}` : null;
}

interface Reservado {
  linha: AssinaturaParaEnvio;
  item: ResumoAgendado;
}

@Injectable()
export class ResumosAgendadosService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly log = new Logger('ResumosAgendados');
  private timer: ReturnType<typeof setInterval> | undefined;
  private rodando = false;

  constructor(
    private readonly repo: AgenteAssinaturasRepositorio,
    private readonly auditoria: AuditoriaService,
    @Inject(AGENTE_RESUMOS) private readonly agente: AgenteResumos,
    @Inject(OPCOES_RESUMOS) private readonly opcoes: OpcoesResumos,
  ) {}

  onApplicationBootstrap() {
    const s = this.opcoes.tickIntervaloS;
    if (s <= 0) return;
    this.timer = setInterval(() => {
      this.tick().catch((erro: unknown) =>
        this.log.error(`tick dos resumos falhou: ${(erro as Error).name}`),
      );
    }, s * 1000);
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  /** null = o tick anterior deste processo ainda está rodando, ou o agente não está configurado. */
  async tick(agora = new Date()): Promise<ResumoTickResumos | null> {
    if (!this.agente.configurado) {
      this.log.warn('resumos pulados: AGENTE_NOTIFICACAO_TOKEN não configurado');
      return null;
    }
    if (this.rodando) return null;
    this.rodando = true;
    try {
      const reservados = await this.reservar(agora);
      const resumo: ResumoTickResumos = { enviados: 0, falhas: 0 };
      for (let i = 0; i < reservados.length; i += LOTE_RESUMOS) {
        const lote = reservados.slice(i, i + LOTE_RESUMOS);
        if (await this.enviar(lote, agora)) resumo.enviados += lote.length;
        else resumo.falhas += lote.length;
      }
      return resumo;
    } finally {
      this.rodando = false;
    }
  }

  private async reservar(agora: Date): Promise<Reservado[]> {
    const reservados: Reservado[] = [];
    for (const linha of await this.repo.paraEnvio()) {
      // o papel mudou depois de assinar: não manda (a tela mostra como indisponível)
      if (!tiposResumoDoPapel(linha.papeis).includes(linha.tipo)) continue;
      const agendado = resumoDevido(linha, agora);
      const telefone = telefoneE164(linha.telefone);
      if (!agendado || !telefone) continue;
      if (!(await this.repo.reservarEnvio(linha.id, agendado, agora))) continue;
      const p = periodoDoResumo(linha.tipo, agendado);
      reservados.push({
        linha,
        item: {
          idEvento: idEventoResumo(linha.tipo, linha.usuarioId, p.referencia),
          tipo: linha.tipo,
          usuarioId: linha.usuarioId,
          telefone,
          periodo: p.periodo,
          anterior: p.anterior,
        },
      });
    }
    return reservados;
  }

  private async enviar(lote: Reservado[], agora: Date): Promise<boolean> {
    try {
      await this.agente.enviarResumos(lote.map((r) => r.item));
    } catch (erro) {
      const status = erro instanceof AgenteErro ? erro.status : (erro as Error).name;
      this.log.error(`resumos falharam (${status}); tentam de novo no próximo tick`);
      for (const { linha } of lote) {
        await this.repo.desfazerEnvio(linha.id, agora, linha.ultimoEnvioEm).catch(() => undefined);
      }
      return false;
    }
    for (const { linha, item } of lote) {
      await this.auditoria.registrar({
        atorId: 'sistema',
        acao: 'agente_assinatura.resumo_enviado',
        entidade: 'usuario',
        entidadeId: linha.usuarioId,
        origem: 'sistema',
        dados: { tipo: item.tipo, periodo: item.periodo, idEvento: item.idEvento },
      });
    }
    return true;
  }
}
