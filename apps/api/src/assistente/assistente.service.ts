// Assistente de gestão no chat web (#105). A API é a única porta do navegador para o agente:
// confere quem pergunta, troca a sessão do Logto por um token delegado (15 min, com papel,
// escopos e C4 da própria pessoa), abre o turno no agente e repassa o SSE. O agente nunca fica
// exposto e o token delegado nunca vai ao navegador nem ao checkpoint.
//
// Auditoria: `assistente_conversa.criada` (só o id: o título é texto da pessoa) e
// `assistente.pergunta` por turno (tamanho, ferramentas e status; nunca o texto da pergunta
// nem o da resposta).
import {
  JANELA_PERGUNTAS_CHAT_MS,
  LIMITE_PERGUNTAS_CHAT,
  podeUsarAssistente,
  tituloDaConversa,
} from '@frota/domain';
import {
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AssinadorDelegado } from '../auth/token-delegado';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import type { Config } from '../config/config';
import { AuditoriaService } from '../core/auditoria.service';
import { CONFIG } from '../core/tokens';
import { AgenteErro } from '../lib/agente.client';
import { LimiteChamadas } from '../mcp/limite';
import { AgenteChatClient, type CorpoTurno } from './agente-chat.client';
import { AssistenteConversasRepositorio } from './assistente.repositorio';
import type { Conversa, HistoricoAgente, PedidoChat } from './assistente.schema';
import type { ResumoTurno } from './repasse';

export const MSG_SEM_PERFIL = 'Seu perfil não usa o assistente.';
export const MSG_NAO_ACHOU = 'Conversa não encontrada.';
export const MSG_DESLIGADO = 'O assistente não está disponível agora.';
export const MSG_LIMITE = `Você fez ${LIMITE_PERGUNTAS_CHAT} perguntas em ${
  JANELA_PERGUNTAS_CHAT_MS / 60_000
} minutos. Espere um pouco para perguntar de novo.`;

/** Tudo que o turno precisa depois das checagens (antes do primeiro byte). */
export interface Turno {
  usuario: Autenticado;
  donoId: string;
  conversa: Conversa;
  nova: boolean;
  token: string;
  corpo: CorpoTurno;
  inicio: number;
}

export interface ConversaComHistorico extends Conversa {
  mensagens: HistoricoAgente['mensagens'];
  pendente: HistoricoAgente['pendente'];
}

/** id em `usuarios` de quem pode conversar; senão 403 (token de serviço e delegado inclusos). */
export function donoDaConversa(usuario: Autenticado): string {
  if (
    usuario.tipo !== 'pessoa' ||
    usuario.delegado ||
    !usuario.usuarioId ||
    !usuario.logtoId ||
    !podeUsarAssistente(usuario.papeis)
  ) {
    throw new ForbiddenException(MSG_SEM_PERFIL);
  }
  return usuario.usuarioId;
}

function paraHttp(erro: unknown): unknown {
  if (!(erro instanceof AgenteErro)) return erro;
  return new HttpException(erro.message, erro.status);
}

@Injectable()
export class AssistenteService {
  private readonly assinador: AssinadorDelegado;
  private readonly limite = new LimiteChamadas(LIMITE_PERGUNTAS_CHAT, JANELA_PERGUNTAS_CHAT_MS);

  constructor(
    private readonly repo: AssistenteConversasRepositorio,
    private readonly agente: AgenteChatClient,
    private readonly auditoria: AuditoriaService,
    @Inject(CONFIG) config: Config,
  ) {
    this.assinador = new AssinadorDelegado(config.API_SERVICE_TOKEN);
  }

  listar(usuario: Autenticado): Promise<Conversa[]> {
    return this.repo.listar(donoDaConversa(usuario));
  }

  /** A conversa e as falas (do checkpointer do agente, na thread da dona do token). */
  async conversa(id: string, usuario: Autenticado): Promise<ConversaComHistorico> {
    const dono = donoDaConversa(usuario);
    const conversa = await this.repo.porId(dono, id);
    if (!conversa) throw new NotFoundException(MSG_NAO_ACHOU);
    try {
      const historico = await this.agente.historico(await this.tokenDe(usuario), id);
      return { ...conversa, mensagens: historico.mensagens, pendente: historico.pendente };
    } catch (erro) {
      throw paraHttp(erro);
    }
  }

  /** Checagens e preparo do turno: tudo que pode falhar com status, antes do stream. */
  async iniciarTurno(pedido: PedidoChat, usuario: Autenticado, agora = Date.now()): Promise<Turno> {
    const dono = donoDaConversa(usuario);
    if (!this.agente.configurado) throw new ServiceUnavailableException(MSG_DESLIGADO);
    let conversa = pedido.conversaId ? await this.repo.porId(dono, pedido.conversaId) : null;
    if (pedido.conversaId && !conversa) throw new NotFoundException(MSG_NAO_ACHOU);
    if (pedido.mensagem !== undefined && !this.limite.consumir(dono, agora)) {
      throw new HttpException(MSG_LIMITE, HttpStatus.TOO_MANY_REQUESTS);
    }
    const nova = !conversa;
    if (!conversa) {
      conversa = await this.repo.criar(dono, tituloDaConversa(pedido.mensagem ?? ''));
      await this.auditoria.registrar({
        atorId: atorId(usuario),
        acao: 'assistente_conversa.criada',
        entidade: 'assistente_conversa',
        entidadeId: conversa.id,
      });
    } else {
      conversa = (await this.repo.tocar(dono, conversa.id, new Date(agora))) ?? conversa;
    }
    return {
      usuario,
      donoId: dono,
      conversa,
      nova,
      token: await this.tokenDe(usuario),
      corpo: {
        conversaId: conversa.id,
        ...(pedido.mensagem !== undefined ? { mensagem: pedido.mensagem } : {}),
        ...(pedido.retomada ? { retomada: pedido.retomada } : {}),
      },
      inicio: agora,
    };
  }

  /** Abre o stream no agente. Conversa nova que nem abriu é apagada (não fica vazia na lista). */
  async abrir(turno: Turno, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
    try {
      return await this.agente.abrirTurno(turno.token, turno.corpo, signal);
    } catch (erro) {
      if (turno.nova) await this.repo.apagar(turno.donoId, turno.conversa.id).catch(() => false);
      throw paraHttp(erro);
    }
  }

  /** Fim do turno (inclusive cancelado): auditoria sem texto. */
  async concluir(turno: Turno, resumo: ResumoTurno, agora = Date.now()): Promise<void> {
    await this.auditoria.registrar({
      atorId: atorId(turno.usuario),
      acao: 'assistente.pergunta',
      entidade: 'assistente_conversa',
      entidadeId: turno.conversa.id,
      dados: {
        canal: 'web',
        retomada: turno.corpo.retomada !== undefined,
        tamanho: turno.corpo.mensagem?.length ?? 0,
        ferramentas: resumo.ferramentas,
        status: resumo.status,
        duracaoMs: Math.max(0, agora - turno.inicio),
      },
    });
  }

  /** Token delegado da própria pessoa (a sessão já traz papel, escopos e C4). */
  private async tokenDe(usuario: Autenticado): Promise<string> {
    const { token } = await this.assinador.assinar({
      usuarioId: usuario.usuarioId!,
      logtoId: usuario.logtoId!,
      nome: usuario.nome,
      papel: usuario.papel,
      papeis: usuario.papeis,
      escopos: usuario.escopos,
      filialId: usuario.filialId,
      departamentoIds: usuario.departamentoIds,
      condutorId: usuario.condutorId,
    });
    return token;
  }
}
