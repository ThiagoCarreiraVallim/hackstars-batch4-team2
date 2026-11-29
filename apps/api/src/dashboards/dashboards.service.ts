// Dashboards salvos (#107). Regras:
// - só pessoas com papel de gestão (os do assistente), pela sessão ou pelo token delegado do
//   agente; o token de serviço sozinho não tem dashboard (403);
// - o dono edita; quem tem um papel de `compartilhado_com` só vê (403 ao editar);
// - widget = consulta do /mcp que a pessoa pode usar, com argumentos válidos; o `kind` vem do
//   catálogo, não de quem pede; arquivo e busca de ids não viram widget (422);
// - `dados` roda cada consulta com a sessão de quem VÊ: o C4 e a LGPD dela valem, mesmo num
//   dashboard compartilhado. Widget fora do perfil de quem vê volta como erro, sem dado.
// Auditoria `dashboard.*` e `dashboard_widget.*` com ids, nome, ferramenta e kind (sem resultado).
import {
  MAX_DASHBOARDS,
  MAX_WIDGETS_DASHBOARD,
  NOME_PAINEL_PADRAO,
  TAMANHO_PADRAO_WIDGET,
  aplicarFiltrosAoWidget,
  aplicarVisualAoArtefato,
  ferramentaViraWidget,
  kindTemVisual,
  podeUsarDashboards,
  proximaPosicao,
  type DadosWidget,
  type FiltrosDashboard,
  type KindWidget,
  type PosicaoWidget,
  type WidgetNovo,
} from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { chavesParaCamel, paraSnake } from '../comum/caixa';
import { erroPostgres } from '../comum/pg-erros.filter';
import { AuditoriaService } from '../core/auditoria.service';
import { LimiteChamadas } from '../mcp/limite';
import { McpService } from '../mcp/mcp.service';
import { DashboardsRepositorio, type DashboardResumo } from './dashboards.repositorio';
import type {
  AtualizarDashboard,
  AtualizarWidget,
  CriarDashboard,
  Dashboard,
  DashboardComWidgets,
  Fixar,
  Posicoes,
  Widget,
  WidgetParaGravar,
} from './dashboards.schema';

export const MSG_SEM_PERFIL = 'Seu perfil não usa dashboards.';
export const MSG_NAO_ACHOU = 'Dashboard não encontrado.';
export const MSG_WIDGET_NAO_ACHOU = 'Widget não encontrado.';
export const MSG_SO_DONO = 'Só quem criou o dashboard pode alterá-lo.';
export const MSG_NOME_REPETIDO = 'Já existe um dashboard com esse nome.';
export const MSG_LIMITE = `Você já tem ${MAX_DASHBOARDS} dashboards. Apague algum para criar outro.`;
export const MSG_LIMITE_WIDGETS = `O dashboard já tem ${MAX_WIDGETS_DASHBOARD} widgets. Remova algum antes.`;
export const MSG_NAO_VIRA_WIDGET =
  'Essa consulta não vira widget: ela gera arquivo ou só busca nomes e ids.';
export const MSG_LIMITE_DADOS = 'Muitas atualizações seguidas. Espere um minuto.';
export const MSG_SEM_VISUAL = 'Esse widget não é gráfico: só barras e séries têm tipo de gráfico.';
export const msgSemConsulta = (nome: string) => `A consulta ${nome} não existe no seu perfil.`;

/** Consultas em paralelo por abertura (o pool do banco é pequeno). */
const PARALELO = 4;

/** Para a resposta: sem o id do dono, com `proprio` (quem chama pode editar). */
export interface DashboardVisto extends Omit<Dashboard, 'usuarioId'> {
  proprio: boolean;
}

export type ResumoVisto = DashboardVisto & { totalWidgets: number };
export type DashboardVistoComWidgets = DashboardVisto & { widgets: Widget[] };

/** id em `usuarios` de quem pode ter dashboards; senão 403 (inclui o token de serviço). */
export function pessoaDoDashboard(usuario: Autenticado): string {
  if (usuario.tipo !== 'pessoa' || !usuario.usuarioId || !podeUsarDashboards(usuario.papeis)) {
    throw new ForbiddenException(MSG_SEM_PERFIL);
  }
  return usuario.usuarioId;
}

function visto<T extends Dashboard>(
  d: T,
  pessoa: string,
): Omit<T, 'usuarioId'> & { proprio: boolean } {
  const { usuarioId, ...resto } = d;
  return { ...resto, proprio: usuarioId === pessoa };
}

const nomeDuplicado = (erro: unknown) => erroPostgres(erro)?.code === '23505';

async function emLotes<T, R>(itens: T[], n: number, f: (item: T) => Promise<R>): Promise<R[]> {
  const saida: R[] = new Array(itens.length);
  let proximo = 0;
  const trabalhador = async () => {
    while (proximo < itens.length) {
      const i = proximo++;
      saida[i] = await f(itens[i]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, trabalhador));
  return saida;
}

@Injectable()
export class DashboardsService {
  private readonly limiteDados = new LimiteChamadas(20, 60_000);

  constructor(
    private readonly repo: DashboardsRepositorio,
    private readonly mcp: McpService,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(usuario: Autenticado): Promise<ResumoVisto[]> {
    const pessoa = pessoaDoDashboard(usuario);
    const lista: DashboardResumo[] = await this.repo.listarVisiveis(pessoa, usuario.papeis);
    return lista.map((d) => visto(d, pessoa));
  }

  async obter(id: string, usuario: Autenticado): Promise<DashboardVistoComWidgets> {
    const pessoa = pessoaDoDashboard(usuario);
    return visto(await this.visivel(id, pessoa, usuario), pessoa);
  }

  async criar(dados: CriarDashboard, usuario: Autenticado): Promise<DashboardVistoComWidgets> {
    const pessoa = pessoaDoDashboard(usuario);
    if (await this.repo.nomeEmUso(pessoa, dados.nome))
      throw new ConflictException(MSG_NOME_REPETIDO);
    if ((await this.repo.contarDoDono(pessoa)) >= MAX_DASHBOARDS) {
      throw new UnprocessableEntityException(MSG_LIMITE);
    }
    const widgets: WidgetParaGravar[] = [];
    for (const [i, w] of dados.widgets.entries()) {
      widgets.push(
        this.paraGravar(
          w,
          usuario,
          widgets.map((x) => x.posicao),
          `widgets.${i}`,
        ),
      );
    }
    let d: DashboardComWidgets;
    try {
      d = await this.repo.criar(
        pessoa,
        { nome: dados.nome, compartilhadoCom: dados.compartilhadoCom },
        widgets,
      );
    } catch (erro) {
      if (nomeDuplicado(erro)) throw new ConflictException(MSG_NOME_REPETIDO);
      throw erro;
    }
    await this.registrar('dashboard.criado', 'dashboard', d.id, usuario, {
      nome: d.nome,
      compartilhadoCom: d.compartilhadoCom,
      widgets: d.widgets.map((w) => ({ id: w.id, ferramenta: w.ferramenta, kind: w.kind })),
    });
    return visto(d, pessoa);
  }

  async atualizar(id: string, dados: AtualizarDashboard, usuario: Autenticado) {
    const pessoa = pessoaDoDashboard(usuario);
    await this.doDono(id, pessoa, usuario);
    if (dados.nome !== undefined && (await this.repo.nomeEmUso(pessoa, dados.nome, id))) {
      throw new ConflictException(MSG_NOME_REPETIDO);
    }
    let d: Dashboard | null;
    try {
      d = await this.repo.atualizar(id, dados);
    } catch (erro) {
      if (nomeDuplicado(erro)) throw new ConflictException(MSG_NOME_REPETIDO);
      throw erro;
    }
    if (!d) throw new NotFoundException(MSG_NAO_ACHOU);
    await this.registrar('dashboard.atualizado', 'dashboard', id, usuario, {
      nome: d.nome,
      compartilhadoCom: d.compartilhadoCom,
    });
    return visto(d, pessoa);
  }

  async apagar(id: string, usuario: Autenticado): Promise<void> {
    const pessoa = pessoaDoDashboard(usuario);
    const d = await this.doDono(id, pessoa, usuario);
    if (!(await this.repo.apagar(id))) throw new NotFoundException(MSG_NAO_ACHOU);
    await this.registrar('dashboard.apagado', 'dashboard', id, usuario, {
      nome: d.nome,
      widgets: d.widgets.length,
    });
  }

  async adicionarWidget(id: string, w: WidgetNovo, usuario: Autenticado): Promise<Widget> {
    const pessoa = pessoaDoDashboard(usuario);
    const d = await this.doDono(id, pessoa, usuario);
    return this.gravarWidget(d, w, usuario);
  }

  async atualizarWidget(
    id: string,
    widgetId: string,
    dados: AtualizarWidget,
    usuario: Autenticado,
  ): Promise<Widget> {
    const pessoa = pessoaDoDashboard(usuario);
    const d = await this.doDono(id, pessoa, usuario);
    const atual = d.widgets.find((x) => x.id === widgetId);
    if (dados.visual && atual && !kindTemVisual(atual.kind)) {
      throw new UnprocessableEntityException(MSG_SEM_VISUAL);
    }
    const w = await this.repo.atualizarWidget(id, widgetId, dados);
    if (!w) throw new NotFoundException(MSG_WIDGET_NAO_ACHOU);
    await this.registrar('dashboard_widget.atualizado', 'dashboard_widget', w.id, usuario, {
      dashboardId: id,
      ...(dados.titulo !== undefined ? { titulo: dados.titulo } : {}),
      ...(dados.posicao ? { posicao: dados.posicao } : {}),
      ...(dados.visual !== undefined ? { visual: dados.visual } : {}),
    });
    return w;
  }

  async apagarWidget(id: string, widgetId: string, usuario: Autenticado): Promise<void> {
    const pessoa = pessoaDoDashboard(usuario);
    const d = await this.doDono(id, pessoa, usuario);
    const w = d.widgets.find((x) => x.id === widgetId);
    if (!w || !(await this.repo.apagarWidget(id, widgetId))) {
      throw new NotFoundException(MSG_WIDGET_NAO_ACHOU);
    }
    await this.registrar('dashboard_widget.apagado', 'dashboard_widget', widgetId, usuario, {
      dashboardId: id,
      ferramenta: w.ferramenta,
      kind: w.kind,
    });
  }

  async salvarPosicoes(id: string, dados: Posicoes, usuario: Autenticado) {
    const pessoa = pessoaDoDashboard(usuario);
    await this.doDono(id, pessoa, usuario);
    const alterados = await this.repo.salvarPosicoes(id, dados.posicoes);
    await this.registrar('dashboard.posicoes_alteradas', 'dashboard', id, usuario, {
      widgets: alterados,
    });
    return { alterados };
  }

  /**
   * "Fixar no painel" (botão do assistente e `fixar_no_painel` do agente): no dashboard
   * escolhido (do dono), senão no próprio mais recente, senão num "Meu painel" novo.
   */
  async fixar(
    dados: Fixar,
    usuario: Autenticado,
  ): Promise<{ dashboard: DashboardVisto; widget: Widget }> {
    const pessoa = pessoaDoDashboard(usuario);
    const { dashboardId, ...w } = dados;
    // confere a consulta antes de criar um dashboard vazio à toa
    this.paraGravar(w, usuario, []);
    let alvo: DashboardComWidgets | null = null;
    if (dashboardId) {
      alvo = await this.doDono(dashboardId, pessoa, usuario);
    } else {
      const recente = await this.repo.maisRecenteDoDono(pessoa);
      alvo = recente ? await this.repo.porId(recente.id) : null;
    }
    if (!alvo) {
      // sem dashboard próprio, nenhum nome está em uso: "Meu painel" está livre
      const novo = await this.criar(
        { nome: NOME_PAINEL_PADRAO, compartilhadoCom: [], widgets: [] },
        usuario,
      );
      alvo = { ...novo, usuarioId: pessoa };
    }
    const widget = await this.gravarWidget(alvo, w, usuario);
    const { id, nome, compartilhadoCom, layout, criadoEm, atualizadoEm } = alvo;
    return {
      dashboard: { id, nome, compartilhadoCom, layout, criadoEm, atualizadoEm, proprio: true },
      widget,
    };
  }

  /** Roda cada widget com a sessão de quem vê e os filtros da tela. */
  async dados(
    id: string,
    filtros: FiltrosDashboard,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<{ dashboardId: string; geradoEm: Date; widgets: DadosWidget[] }> {
    const pessoa = pessoaDoDashboard(usuario);
    const d = await this.visivel(id, pessoa, usuario);
    if (!this.limiteDados.consumir(pessoa, agora.getTime())) {
      throw new HttpException(MSG_LIMITE_DADOS, HttpStatus.TOO_MANY_REQUESTS);
    }
    const widgets = await emLotes(d.widgets, PARALELO, async (w): Promise<DadosWidget> => {
      const f = this.mcp.ferramenta(w.ferramenta, usuario);
      const aceitas = f ? Object.keys(f.entrada.shape) : [];
      const args = aplicarFiltrosAoWidget(aceitas, w.argumentos, filtros);
      const r = await this.mcp.consultar(w.ferramenta, args, usuario, agora);
      // o tipo de gráfico salvo vai no artefato (#134); o desenho é do cartão
      return r.ok
        ? { id: w.id, ok: true, artefato: aplicarVisualAoArtefato(r.artefato, w.visual) }
        : { id: w.id, ok: false, erro: { categoria: r.categoria, mensagem: r.mensagem } };
    });
    return { dashboardId: d.id, geradoEm: agora, widgets };
  }

  // --- apoio ---------------------------------------------------------------------------------

  private async visivel(id: string, pessoa: string, usuario: Autenticado) {
    const d = await this.repo.porId(id);
    const ve =
      d && (d.usuarioId === pessoa || d.compartilhadoCom.some((p) => usuario.papeis.includes(p)));
    if (!d || !ve) throw new NotFoundException(MSG_NAO_ACHOU);
    return d;
  }

  private async doDono(id: string, pessoa: string, usuario: Autenticado) {
    const d = await this.visivel(id, pessoa, usuario);
    if (d.usuarioId !== pessoa) throw new ForbiddenException(MSG_SO_DONO);
    return d;
  }

  private async gravarWidget(d: DashboardComWidgets, w: WidgetNovo, usuario: Autenticado) {
    if (d.widgets.length >= MAX_WIDGETS_DASHBOARD) {
      throw new UnprocessableEntityException(MSG_LIMITE_WIDGETS);
    }
    const gravar = this.paraGravar(
      w,
      usuario,
      d.widgets.map((x) => x.posicao),
    );
    const widget = await this.repo.adicionarWidget(d.id, gravar);
    await this.registrar('dashboard_widget.criado', 'dashboard_widget', widget.id, usuario, {
      dashboardId: d.id,
      ferramenta: widget.ferramenta,
      kind: widget.kind,
      ...(widget.visual ? { visual: widget.visual } : {}),
    });
    return widget;
  }

  /** Confere a consulta no catálogo de quem pede e resolve kind, título e posição. */
  private paraGravar(
    w: WidgetNovo,
    usuario: Autenticado,
    ocupadas: PosicaoWidget[],
    campo = '',
  ): WidgetParaGravar {
    const f = this.mcp.ferramenta(w.ferramenta, usuario);
    if (!f) throw new UnprocessableEntityException(msgSemConsulta(w.ferramenta));
    if (!ferramentaViraWidget(f.nome, f.artefato)) {
      throw new UnprocessableEntityException(MSG_NAO_VIRA_WIDGET);
    }
    const argumentos = chavesParaCamel(w.argumentos) as Record<string, unknown>;
    const lida = f.entrada.safeParse(argumentos);
    if (!lida.success) {
      const prefixo = campo ? `${campo}.argumentos` : 'argumentos';
      throw new BadRequestException({
        statusCode: 400,
        message: 'Argumentos inválidos para a consulta.',
        erros: lida.error.issues.map((i) => ({
          campo: [
            prefixo,
            ...i.path.map((p) => (typeof p === 'string' ? paraSnake(p) : String(p))),
          ].join('.'),
          mensagem: i.message,
        })),
      });
    }
    const kind = f.artefato as KindWidget;
    return {
      ferramenta: f.nome,
      argumentos,
      kind,
      titulo: w.titulo ?? f.titulo,
      // tipo de gráfico só em barras e séries (#134); nos outros formatos não muda nada
      visual: w.visual && kindTemVisual(kind) ? w.visual : null,
      posicao: w.posicao ?? proximaPosicao(ocupadas, TAMANHO_PADRAO_WIDGET[kind]),
    };
  }

  private registrar(
    acao: string,
    entidade: string,
    entidadeId: string,
    usuario: Autenticado,
    dados: Record<string, unknown>,
  ) {
    return this.auditoria.registrar({
      atorId: atorId(usuario),
      acao,
      entidade,
      entidadeId,
      dados: { ...dados, ...(usuario.delegado ? { delegado: true } : {}) },
    });
  }
}
