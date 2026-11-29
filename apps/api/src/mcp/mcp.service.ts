// Servidor MCP só de leitura (#99): JSON-RPC 2.0 no transporte Streamable HTTP, sem sessão e
// com resposta JSON (sem SSE). Métodos: initialize, ping, tools/list e tools/call; as
// notificações (sem `id`) só recebem 202. Cada pedido roda com a sessão de quem pergunta.
import { artefatoSchema, type Artefato } from '@frota/domain';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { chavesParaCamel } from '../comum/caixa';
import { AuditoriaService } from '../core/auditoria.service';
import { categorizar, textoErro, type CategoriaErro } from './erros';
import { cortarResumo, esquemaEntrada, podeUsar, type Ferramenta } from './ferramenta';
import { LimiteChamadas } from './limite';

export const FERRAMENTAS = Symbol('FERRAMENTAS_MCP');

/** Versões do protocolo aceitas, da mais nova para a mais antiga. */
export const PROTOCOLOS = ['2025-06-18', '2025-03-26', '2024-11-05'] as const;
export const SERVIDOR = { name: 'frota-mcp', title: 'FrotAI', version: '0.1.0' } as const;

const ERRO = {
  requisicaoInvalida: -32600,
  metodoDesconhecido: -32601,
  parametrosInvalidos: -32602,
  interno: -32603,
} as const;

const idSchema = z.union([z.string(), z.number()]);
const mensagemSchema = z.object({
  jsonrpc: z.literal('2.0'),
  id: idSchema.optional(),
  method: z.string().min(1),
  params: z.record(z.string(), z.unknown()).optional(),
});
const chamadaSchema = z.object({
  name: z.string().min(1),
  arguments: z.record(z.string(), z.unknown()).optional(),
});

type Id = z.infer<typeof idSchema> | null;
export type RespostaJsonRpc =
  | { jsonrpc: '2.0'; id: Id; result: unknown }
  | { jsonrpc: '2.0'; id: Id; error: { code: number; message: string } };

export interface ResultadoChamada {
  content: { type: 'text'; text: string }[];
  structuredContent?: Record<string, unknown>;
  isError?: true;
}

/** Resultado de `consultar`: o artefato ou o erro (categoria de `erros.ts`). */
export type ResultadoConsulta =
  { ok: true; artefato: Artefato } | { ok: false; categoria: CategoriaErro; mensagem: string };

const falha = (categoria: CategoriaErro, mensagem: string): ResultadoChamada => ({
  content: [{ type: 'text', text: textoErro(categoria, mensagem) }],
  isError: true,
});

/** Argumentos no audit_log: os da chamada, cortados (nada de resultado). */
function argumentosParaAuditoria(args: Record<string, unknown>): unknown {
  const json = JSON.stringify(args);
  return json.length <= 2000 ? args : { cortado: true, tamanho: json.length };
}

@Injectable()
export class McpService {
  private readonly log = new Logger('Mcp');
  private readonly limite = new LimiteChamadas(60, 60_000);

  constructor(
    @Inject(FERRAMENTAS) private readonly ferramentas: Ferramenta[],
    private readonly auditoria: AuditoriaService,
  ) {
    const nomes = ferramentas.map((f) => f.nome);
    const repetidos = nomes.filter((n, i) => nomes.indexOf(n) !== i);
    if (repetidos.length) throw new Error(`Ferramenta MCP repetida: ${repetidos.join(', ')}`);
  }

  /** O que a pessoa pode usar (filtrado por `can()` e pela regra de papel). */
  disponiveis(usuario: Autenticado): Ferramenta[] {
    return this.ferramentas.filter((f) => podeUsar(f, usuario));
  }

  listar(usuario: Autenticado) {
    return {
      tools: this.disponiveis(usuario).map((f) => ({
        name: f.nome,
        title: f.titulo,
        description: f.descricao,
        inputSchema: esquemaEntrada(f),
        annotations: {
          title: f.titulo,
          readOnlyHint: true,
          destructiveHint: false,
          idempotentHint: true,
          openWorldHint: false,
        },
        // o canal sabe de antemão que cartão desenhar
        _meta: { 'frota/artefato': f.artefato },
      })),
    };
  }

  /** A ferramenta, se existe e a pessoa pode usar; senão `null`. */
  ferramenta(nome: string, usuario: Autenticado): Ferramenta | null {
    return this.disponiveis(usuario).find((x) => x.nome === nome) ?? null;
  }

  /** tools/call. `null` = ferramenta desconhecida ou fora do perfil (erro de protocolo). */
  async chamar(
    nome: string,
    args: Record<string, unknown>,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<ResultadoChamada | null> {
    const f = this.ferramenta(nome, usuario);
    if (!f) return null;
    const inicio = Date.now();
    let resultado: ResultadoChamada;
    let erro: CategoriaErro | undefined;
    if (!this.limite.consumir(usuario.usuarioId ?? atorId(usuario), agora.getTime())) {
      erro = 'RATE_LIMITED';
      resultado = falha(erro, 'Muitas consultas seguidas.');
    } else {
      const r = await this.executar(f, args, usuario, agora);
      if (r.ok) {
        resultado = { content: [{ type: 'text', text: cortarResumo(r.resumo) }] };
        if (r.artefato) resultado.structuredContent = r.artefato;
      } else {
        erro = r.categoria;
        resultado = falha(r.categoria, r.mensagem);
      }
    }
    await this.auditar(f.nome, args, usuario, Date.now() - inicio, erro);
    return resultado;
  }

  /**
   * Uma consulta fora do protocolo, para os widgets dos dashboards (#107): mesma checagem de
   * perfil, de entrada e de artefato, com a sessão de quem vê. Sem o limite e sem o
   * `agente.ferramenta` do agente (quem limita e audita é o `DashboardsService`).
   */
  async consultar(
    nome: string,
    args: Record<string, unknown>,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<ResultadoConsulta> {
    const f = this.ferramenta(nome, usuario);
    if (!f) {
      return { ok: false, categoria: 'UNAUTHORIZED', mensagem: 'Consulta fora do seu perfil.' };
    }
    const r = await this.executar(f, args, usuario, agora);
    if (!r.ok) return r;
    if (!r.artefato) return { ok: false, categoria: 'INTERNAL', mensagem: 'Resultado inválido.' };
    return { ok: true, artefato: r.artefato as Artefato };
  }

  private async executar(
    f: Ferramenta,
    args: Record<string, unknown>,
    usuario: Autenticado,
    agora: Date,
  ): Promise<
    | { ok: true; resumo: string; artefato?: Record<string, unknown> }
    | { ok: false; categoria: CategoriaErro; mensagem: string }
  > {
    try {
      const entrada = f.entrada.parse(chavesParaCamel(args));
      const { resumo, artefato } = await f.executar(entrada, { usuario, agora });
      const valido = artefatoSchema.safeParse(artefato);
      if (valido.success && valido.data.kind === f.artefato) {
        return { ok: true, resumo, artefato: valido.data as Record<string, unknown> };
      }
      // defeito de quem montou o artefato: o texto segue, o cartão não sai torto
      this.log.error(`artefato inválido em ${f.nome}: ${valido.error?.message ?? 'kind'}`);
      return { ok: true, resumo };
    } catch (e) {
      const { categoria, mensagem } = categorizar(e);
      if (categoria === 'INTERNAL') {
        this.log.error(`ferramenta ${f.nome} falhou: ${(e as Error)?.stack ?? String(e)}`);
      }
      return { ok: false, categoria, mensagem };
    }
  }

  private async auditar(
    nome: string,
    args: Record<string, unknown>,
    usuario: Autenticado,
    duracaoMs: number,
    erro: CategoriaErro | undefined,
  ) {
    await this.auditoria
      .registrar({
        atorId: atorId(usuario),
        acao: 'agente.ferramenta',
        entidade: 'ferramenta',
        entidadeId: nome,
        dados: {
          ferramenta: nome,
          argumentos: argumentosParaAuditoria(args),
          duracaoMs,
          ok: !erro,
          ...(erro ? { erro } : {}),
          delegado: usuario.delegado === true,
        },
      })
      .catch((e: unknown) =>
        this.log.error(`audit_log falhou para agente.ferramenta: ${(e as Error).name}`),
      );
  }

  /** Uma mensagem JSON-RPC. `null` = notificação (o controller responde 202 sem corpo). */
  async responder(corpo: unknown, usuario: Autenticado): Promise<RespostaJsonRpc | null> {
    const m = mensagemSchema.safeParse(corpo);
    if (!m.success) {
      const id = idSchema.safeParse((corpo as { id?: unknown } | null)?.id);
      return this.erro(
        id.success ? id.data : null,
        ERRO.requisicaoInvalida,
        'Requisição inválida.',
      );
    }
    const { id, method, params } = m.data;
    if (id === undefined) return null;
    const ok = (result: unknown): RespostaJsonRpc => ({ jsonrpc: '2.0', id, result });

    switch (method) {
      case 'initialize': {
        const pedida = params?.protocolVersion;
        const versao = PROTOCOLOS.find((p) => p === pedida) ?? PROTOCOLOS[0];
        return ok({
          protocolVersion: versao,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVIDOR,
          instructions:
            'Ferramentas só de leitura da frota, com a permissão e a área de quem pergunta. ' +
            'Use opcoes_filtro para trocar nomes de empresa, unidade ou setor por ids. ' +
            'Os números estão no artefato (structuredContent); não os reescreva de cabeça.',
        });
      }
      case 'ping':
        return ok({});
      case 'tools/list':
        return ok(this.listar(usuario));
      case 'tools/call': {
        const c = chamadaSchema.safeParse(params ?? {});
        if (!c.success) {
          return this.erro(id, ERRO.parametrosInvalidos, 'Informe name e arguments.');
        }
        try {
          const r = await this.chamar(c.data.name, c.data.arguments ?? {}, usuario);
          if (!r) {
            return this.erro(
              id,
              ERRO.parametrosInvalidos,
              `Ferramenta desconhecida: ${c.data.name}`,
            );
          }
          return ok(r);
        } catch (e) {
          this.log.error(`tools/call falhou: ${(e as Error)?.stack ?? String(e)}`);
          return this.erro(id, ERRO.interno, 'Erro interno.');
        }
      }
      default:
        return this.erro(id, ERRO.metodoDesconhecido, `Método não suportado: ${method}`);
    }
  }

  private erro(id: Id, code: number, message: string): RespostaJsonRpc {
    return { jsonrpc: '2.0', id, error: { code, message } };
  }
}
