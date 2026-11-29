// Empréstimo de veículo entre departamentos (F01, #45). Regra de aplicação: permissão pelos
// papéis da sessão, transições pela máquina de estados do domínio, histórico + audit_log em
// toda transição e avisos C1. Aviso que falha não desfaz a transição.
import {
  EMPRESTIMO_SITUACAO_ROTULOS,
  TransicaoEmprestimoInvalida,
  codigoEmprestimo,
  devolucaoPrevista,
  diferencaSaidaDevolucao,
  formatarKm,
  problemasDoChecklist,
  proximaSituacao,
  validarChecklistEmprestimo,
  validarPedido,
  type EmprestimoAcao,
  type EmprestimoSituacao,
} from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { AgenteErro } from '../lib/agente.client';
import { AvisosEmprestimo, montarAvisos, type Destinatario } from './avisos.port';
import { ChecklistsDoEmprestimo, type ModeloEmprestimo } from './checklists.port';
import type {
  Autorizacao,
  ChecklistEmprestimo,
  CriarEmprestimo,
  Designacao,
  DetalheResposta,
  EmprestimoResposta,
  FiltrosDisponiveis,
  FiltrosEmprestimos,
  FiltrosEquipe,
  LadoChecklistResposta,
  Tarefa,
  VeiculoDisponivel,
} from './emprestimos.schema';
import {
  EmprestimosRepositorio,
  type EmprestimoLinha,
  type GestorDeSetor,
  type MudancaEmprestimo,
} from './emprestimos.repositorio';
import {
  acoesPermitidas,
  cuidaDoSetor,
  ehSolicitante,
  origem,
  perfil,
  podeCancelar,
  podeVer,
  responsavelDevolucao,
  podePedir,
  responsavelSaida,
  veTudo,
} from './permissoes';

export const MSG = {
  semLeitura: 'Seu perfil não acompanha empréstimos de veículos.',
  soGestorPede: 'Só o gestor de departamento ou o Gestor de Frota pede veículo emprestado.',
  semFilial: 'Seu usuário não tem filial: peça ao Gestor de Frota para ajustar.',
  foraDosSetores: 'Você só pede veículo para os seus departamentos.',
  naoEncontrado: 'Empréstimo não encontrado.',
  naoESeu: 'Este empréstimo não é do seu setor.',
  soFrotaAutoriza: 'Só o Gestor de Frota autoriza empréstimos.',
  motivoRecusa: 'Informe o motivo da recusa.',
  soDonoDesigna: 'Só o gestor do setor que empresta indica quem faz o checklist de saída.',
  soDestinoDevolve: 'Só o gestor do setor que pegou o veículo pede a devolução.',
  naoETarefa: 'Esta tarefa não é sua ou já foi feita.',
  soQuemPediuCancela: 'Só quem pediu ou o Gestor de Frota cancela o empréstimo.',
  mudou: 'Este empréstimo mudou enquanto você respondia. Atualize a página.',
  semModelo: 'Nenhum modelo de checklist ativo. Fale com o Gestor de Frota.',
  semEquipe: 'Seu perfil não vê as equipes.',
} as const;

const primeiroNome = (nome: string | null | undefined, padrao: string) =>
  nome?.trim().split(/\s+/)[0] || padrao;

/** Ponto final, menos se a frase já termina em pontuação (ex.: pergunta). */
const frase = (t: string) => (/[.?!]$/.test(t) ? t : `${t}.`);

const dias = (n: number) => `${n} ${n === 1 ? 'dia' : 'dias'}`;

/** 400 com a lista de mensagens (a tela mostra em lista). */
function erroDeValidacao(mensagens: string[]): BadRequestException {
  return new BadRequestException({ statusCode: 400, message: mensagens.join(' '), mensagens });
}

function transicao(situacao: EmprestimoSituacao | null, acao: EmprestimoAcao) {
  try {
    return proximaSituacao(situacao, acao);
  } catch (erro) {
    if (erro instanceof TransicaoEmprestimoInvalida) throw new ConflictException(erro.message);
    throw erro;
  }
}

/** Pessoa que pediu, se tiver cadastro (para o aviso). */
const solicitanteAviso = (e: EmprestimoLinha): Destinatario[] =>
  e.solicitantePessoaId ? [{ pessoaId: e.solicitantePessoaId, papel: 'solicitante' }] : [];

/** Gestores que cuidam do setor (filial + departamento). */
export function gestoresDoSetor(
  gestores: GestorDeSetor[],
  filialId: string,
  departamentoId: string,
): GestorDeSetor[] {
  return gestores.filter(
    (g) =>
      g.filialId === filialId && (!g.departamentoIds || g.departamentoIds.includes(departamentoId)),
  );
}

@Injectable()
export class EmprestimosService {
  private readonly log = new Logger('Emprestimos');

  constructor(
    private readonly repo: EmprestimosRepositorio,
    private readonly checklists: ChecklistsDoEmprestimo,
    private readonly avisos: AvisosEmprestimo,
    private readonly auditoria: AuditoriaService,
  ) {}

  // --- leitura -----------------------------------------------------------------------------

  private exigirLeitura(u: Autenticado) {
    const p = perfil(u);
    if (!veTudo(p) && !p.gestor) throw new ForbiddenException(MSG.semLeitura);
  }

  private async carregar(id: string): Promise<EmprestimoLinha> {
    const e = await this.repo.porId(id);
    if (!e) throw new NotFoundException(MSG.naoEncontrado);
    return e;
  }

  /** Setores de origem com gestor cadastrado (sem gestor, o Gestor de Frota designa a saída). */
  private async origensComGestor(linhas: EmprestimoLinha[]) {
    const gestores = await this.repo.gestoresDasFiliais([
      ...new Set(linhas.map((e) => e.filialId)),
    ]);
    return (e: EmprestimoLinha) =>
      gestoresDoSetor(gestores, e.filialId, e.departamentoOrigemId).length > 0;
  }

  private resposta(
    u: Autenticado,
    e: EmprestimoLinha,
    temGestor: (e: EmprestimoLinha) => boolean,
  ): EmprestimoResposta {
    return {
      id: e.id,
      codigo: codigoEmprestimo(e.numero),
      criadoEm: e.criadoEm,
      veiculo: { id: e.veiculoId, placa: e.placa, modelo: e.modelo },
      filial: { id: e.filialId, nome: e.filialNome },
      departamentoOrigem: { id: e.departamentoOrigemId, nome: e.departamentoOrigemNome },
      filialDestino: { id: e.filialDestinoId, nome: e.filialDestinoNome },
      departamentoDestino: { id: e.departamentoDestinoId, nome: e.departamentoDestinoNome },
      solicitante: e.solicitadoPor
        ? { id: e.solicitadoPor, nome: e.solicitanteNome ?? 'Gestor' }
        : null,
      condutor: { id: e.condutorId, nome: e.condutorNome },
      dias: e.dias,
      motivo: e.motivo,
      situacao: e.situacao,
      motivoRecusa: e.motivoRecusa,
      problemaNovo: e.problemasNovos.length > 0,
      saidaExecutor: e.saidaExecutorId
        ? { id: e.saidaExecutorId, nome: e.saidaExecutorNome ?? '' }
        : null,
      devolucaoExecutor: e.devolucaoExecutorId
        ? { id: e.devolucaoExecutorId, nome: e.devolucaoExecutorNome ?? '' }
        : null,
      devolucaoPrevistaEm: e.devolucaoPrevistaEm,
      acoesPermitidas: acoesPermitidas(u, e, temGestor(e)),
    };
  }

  async listar(u: Autenticado, filtros: FiltrosEmprestimos): Promise<EmprestimoResposta[]> {
    this.exigirLeitura(u);
    const linhas = (await this.repo.listar(filtros)).filter((e) => podeVer(u, e));
    const temGestor = await this.origensComGestor(linhas);
    return linhas.map((e) => this.resposta(u, e, temGestor));
  }

  async detalhe(u: Autenticado, id: string): Promise<DetalheResposta> {
    this.exigirLeitura(u);
    const e = await this.carregar(id);
    if (!podeVer(u, e)) throw new ForbiddenException(MSG.naoESeu);
    const temGestor = await this.origensComGestor([e]);
    const ids = [e.saidaChecklistId, e.devolucaoChecklistId].filter((x): x is string => !!x);
    const [resumos, historico] = await Promise.all([
      this.repo.resumoChecklists(ids),
      this.repo.historico(e.id),
    ]);
    const lado = (
      feitoEm: Date | null,
      executor: string | null,
      responsavel: string,
      km: number | null,
      nivel: EmprestimoLinha['saidaNivelCombustivel'],
      problemas: string[],
      checklistId: string | null,
    ): LadoChecklistResposta => {
      const r = checklistId ? resumos.get(checklistId) : undefined;
      return {
        feitoEm,
        por: executor,
        responsavel,
        km,
        nivelCombustivel: nivel,
        fotos: r?.fotos ?? 0,
        problemas,
        observacoes: r?.observacoes ?? null,
        checklistId,
      };
    };
    const devolvido =
      e.situacao === 'devolvido' && e.saidaNivelCombustivel && e.devolucaoNivelCombustivel;
    return {
      ...this.resposta(u, e, temGestor),
      saida: lado(
        e.saidaEm,
        e.saidaExecutorNome,
        e.saidaDesignadoPorNome ?? `gestor do ${e.departamentoOrigemNome}`,
        e.saidaKm,
        e.saidaNivelCombustivel,
        e.saidaProblemas,
        e.saidaChecklistId,
      ),
      devolucao: lado(
        e.devolvidoEm,
        e.devolucaoExecutorNome,
        e.solicitanteNome ?? `gestor do ${e.departamentoDestinoNome}`,
        e.devolucaoKm,
        e.devolucaoNivelCombustivel,
        e.devolucaoProblemas,
        e.devolucaoChecklistId,
      ),
      diferenca: devolvido
        ? {
            kmRodados: e.kmRodados ?? 0,
            combustivel: `${e.saidaNivelCombustivel} → ${e.devolucaoNivelCombustivel}`,
            problemasNovos: e.problemasNovos,
          }
        : null,
      historico,
    };
  }

  /**
   * Veículos para pedir emprestado: de outros setores, sem empréstimo ativo, com `bloqueado`.
   * Todas as filiais (cascata filial → setor → veículo do protótipo v14) ou só `filialId`.
   */
  async disponiveis(
    u: Autenticado,
    f: FiltrosDisponiveis,
    agora = new Date(),
  ): Promise<VeiculoDisponivel[]> {
    const p = perfil(u);
    if (!podePedir(p)) throw new ForbiddenException(MSG.soGestorPede);
    if (
      f.paraDepartamentoId &&
      !p.dev &&
      u.departamentoIds.length &&
      !u.departamentoIds.includes(f.paraDepartamentoId)
    )
      throw new ForbiddenException(MSG.foraDosSetores);
    const todos = await this.repo.veiculos(f.filialId);
    const doDestino = (v: (typeof todos)[number]) =>
      f.paraDepartamentoId
        ? v.departamentoId === f.paraDepartamentoId && (!u.filialId || v.filialId === u.filialId)
        : !p.dev && cuidaDoSetor(u, { filialId: v.filialId, departamentoId: v.departamentoId! });
    const candidatos = todos.filter((v) => v.departamentoId && !doDestino(v));
    const ativos = await this.repo.comEmprestimoAtivo(candidatos.map((v) => v.id));
    const livres = candidatos.filter((v) => !ativos.has(v.id));
    const bloqueados = await this.checklists.bloqueados(livres, agora);
    return livres.map((v) => ({
      id: v.id,
      placa: v.placa,
      modelo: v.modelo,
      filial: { id: v.filialId, nome: v.filialNome },
      departamento: { id: v.departamentoId!, nome: v.departamentoNome ?? '' },
      bloqueado: bloqueados.has(v.id),
    }));
  }

  async equipe(u: Autenticado, f: FiltrosEquipe) {
    const p = perfil(u);
    if (!p.gestor && !p.frota) throw new ForbiddenException(MSG.semEquipe);
    return this.repo.equipe(f.departamentoId, f.filialId);
  }

  /** Para a C4: veículos emprestados agora aos departamentos (listas do setor que pegou). */
  async veiculosEmprestadosPara(departamentoIds: string[]) {
    const linhas = await this.repo.listar({ emprestadosPara: departamentoIds });
    return linhas.map((e) => ({
      veiculoId: e.veiculoId,
      placa: e.placa,
      emprestimoId: e.id,
      codigo: codigoEmprestimo(e.numero),
      departamentoDestinoId: e.departamentoDestinoId,
    }));
  }

  // --- pedido ------------------------------------------------------------------------------

  async criar(u: Autenticado, d: CriarEmprestimo, agora = new Date()): Promise<EmprestimoResposta> {
    const p = perfil(u);
    if (!podePedir(p)) throw new ForbiddenException(MSG.soGestorPede);
    // o gestor de departamento pede para a filial dele; o gestor de frota, para a de quem vai usar
    const gestorDoSetor = p.gestor && !p.frota && !p.dev;
    if (gestorDoSetor && !u.filialId) throw new ForbiddenException(MSG.semFilial);
    if (!p.dev && u.departamentoIds.length && !u.departamentoIds.includes(d.paraDepartamentoId))
      throw new ForbiddenException(MSG.foraDosSetores);

    const [veiculo, condutor, destino] = await Promise.all([
      this.repo.veiculo(d.veiculoId),
      this.repo.pessoa(d.condutorId),
      this.repo.departamento(d.paraDepartamentoId),
    ]);
    if (!destino?.ativo) throw erroDeValidacao(['Escolha o departamento.']);
    const filialDestinoId =
      u.filialId ??
      (gestorDoSetor || p.dev || !condutor?.ativo ? null : condutor.filialId) ??
      veiculo?.filialId ??
      null;
    const daEquipe =
      condutor?.ativo &&
      condutor.departamentoId === d.paraDepartamentoId &&
      (!filialDestinoId || condutor.filialId === filialDestinoId);
    const ativo = veiculo
      ? (await this.repo.comEmprestimoAtivo([veiculo.id])).has(veiculo.id)
      : false;
    const bloqueado = veiculo
      ? (await this.checklists.bloqueados([veiculo], agora)).has(veiculo.id)
      : false;
    const erros = validarPedido({
      veiculo,
      emprestimoAtivo: ativo,
      bloqueado,
      paraDepartamentoId: d.paraDepartamentoId,
      paraFilialId: filialDestinoId,
      condutorId: daEquipe ? d.condutorId : null,
      dias: d.dias,
      motivo: d.motivo,
    });
    if (veiculo && !veiculo.departamentoId) erros.push('Este veículo não tem departamento.');
    if (erros.length || !veiculo?.departamentoId || !filialDestinoId) throw erroDeValidacao(erros);

    const situacao = transicao(null, 'solicitar');
    const quem = primeiroNome(u.nome, 'Gestor');
    const id = await this.repo.inserir(
      {
        veiculoId: veiculo.id,
        filialId: veiculo.filialId,
        departamentoOrigemId: veiculo.departamentoId,
        filialDestinoId,
        departamentoDestinoId: d.paraDepartamentoId,
        solicitadoPor: u.usuarioId,
        condutorId: d.condutorId,
        dias: d.dias,
        motivo: d.motivo,
      },
      {
        atorId: atorId(u),
        situacao,
        texto: `Pedido por ${quem} (${destino.nome}) para ${dias(d.dias)}.`,
        ocorridoEm: agora,
      },
    );
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'emprestimo.solicitado',
      entidade: 'emprestimo',
      entidadeId: id,
      dados: {
        veiculoId: veiculo.id,
        departamentoOrigemId: veiculo.departamentoId,
        departamentoDestinoId: d.paraDepartamentoId,
        condutorId: d.condutorId,
        dias: d.dias,
      },
    });
    const e = (await this.repo.porId(id))!;
    const gestores = await this.repo.gestoresDasFiliais([e.filialId]);
    await this.avisar(u, e, 'solicitado', [
      ...(await this.gestoresFrota()),
      ...this.gestoresOrigem(gestores, e),
    ]);
    return this.resposta(
      u,
      e,
      () => gestoresDoSetor(gestores, e.filialId, e.departamentoOrigemId).length > 0,
    );
  }

  // --- autorização -------------------------------------------------------------------------

  async autorizar(
    u: Autenticado,
    id: string,
    a: Autorizacao,
    agora = new Date(),
  ): Promise<EmprestimoResposta> {
    if (!perfil(u).frota) throw new ForbiddenException(MSG.soFrotaAutoriza);
    const motivo = a.motivo?.trim();
    if (!a.aprovado && !motivo) throw erroDeValidacao([MSG.motivoRecusa]);
    const e = await this.carregar(id);
    const situacao = transicao(e.situacao, a.aprovado ? 'autorizar' : 'recusar');
    const quem = primeiroNome(u.nome, 'Gestor de Frota');
    await this.mudar(e, {
      situacao,
      mudanca: {
        situacao,
        autorizadoPor: atorId(u),
        autorizadoEm: agora,
        motivoRecusa: a.aprovado ? null : motivo,
      },
      texto: a.aprovado ? `Autorizado por ${quem}.` : frase(`Recusado por ${quem}: ${motivo}`),
      u,
      agora,
    });
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: a.aprovado ? 'emprestimo.autorizado' : 'emprestimo.recusado',
      entidade: 'emprestimo',
      entidadeId: e.id,
      dados: { de: e.situacao, para: situacao },
    });
    const depois = (await this.repo.porId(id))!;
    const gestores = await this.repo.gestoresDasFiliais([depois.filialId]);
    if (a.aprovado) {
      const daOrigem = this.gestoresOrigem(gestores, depois);
      await this.avisar(u, depois, situacao, [
        ...solicitanteAviso(depois),
        ...(daOrigem.length ? daOrigem : await this.gestoresFrota()),
      ]);
    } else {
      await this.avisar(u, depois, situacao, solicitanteAviso(depois));
    }
    return this.resposta(
      u,
      depois,
      () => gestoresDoSetor(gestores, depois.filialId, depois.departamentoOrigemId).length > 0,
    );
  }

  // --- designação --------------------------------------------------------------------------

  async designar(
    u: Autenticado,
    id: string,
    d: Designacao,
    agora = new Date(),
  ): Promise<EmprestimoResposta> {
    const e = await this.carregar(id);
    const saida = d.etapa === 'saida';
    const situacao = transicao(e.situacao, saida ? 'designar_saida' : 'pedir_devolucao');
    const temGestor = await this.origensComGestor([e]);
    if (saida && !responsavelSaida(u, e, temGestor(e)))
      throw new ForbiddenException(MSG.soDonoDesigna);
    if (!saida && !responsavelDevolucao(u, e)) throw new ForbiddenException(MSG.soDestinoDevolve);

    const executor = await this.repo.pessoa(d.executorId);
    const setor = saida
      ? {
          filialId: e.filialId,
          departamentoId: e.departamentoOrigemId,
          nome: e.departamentoOrigemNome,
        }
      : {
          filialId: e.filialDestinoId,
          departamentoId: e.departamentoDestinoId,
          nome: e.departamentoDestinoNome,
        };
    if (
      !executor?.ativo ||
      executor.departamentoId !== setor.departamentoId ||
      executor.filialId !== setor.filialId
    )
      throw erroDeValidacao([`Escolha alguém da equipe do ${setor.nome}.`]);

    const quem = primeiroNome(u.nome, 'Gestor');
    const nomeExecutor = primeiroNome(executor.nome, 'a pessoa');
    const mudanca: MudancaEmprestimo = saida
      ? { saidaExecutorId: executor.id, saidaDesignadoPor: atorId(u) }
      : { situacao, devolucaoExecutorId: executor.id, devolucaoDesignadoPor: atorId(u) };
    await this.mudar(e, {
      situacao,
      mudanca,
      texto: `Checklist de ${saida ? 'saída' : 'devolução'} designado a ${nomeExecutor} por ${quem}.`,
      u,
      agora,
    });
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'emprestimo.designado',
      entidade: 'emprestimo',
      entidadeId: e.id,
      dados: { etapa: d.etapa, executorId: executor.id, de: e.situacao, para: situacao },
    });
    const depois = (await this.repo.porId(id))!;
    await this.avisar(
      u,
      depois,
      saida ? 'saida_designada' : situacao,
      [{ pessoaId: executor.id, papel: 'executor' }],
      { etapa: d.etapa },
    );
    return this.resposta(u, depois, temGestor);
  }

  // --- tarefas do executor (app do condutor) -----------------------------------------------

  async tarefas(u: Autenticado): Promise<Tarefa[]> {
    if (!u.condutorId) return [];
    const linhas = await this.repo.listar({ executorId: u.condutorId });
    if (!linhas.length) return [];
    const modelo = await this.checklists.modelo();
    return linhas.map((e) => this.tarefa(e, modelo));
  }

  private tarefa(e: EmprestimoLinha, modelo: ModeloEmprestimo | null): Tarefa {
    const saida = e.situacao === 'saida_pendente';
    return {
      emprestimoId: e.id,
      codigo: codigoEmprestimo(e.numero),
      etapa: saida ? 'saida' : 'devolucao',
      veiculo: { id: e.veiculoId, placa: e.placa, modelo: e.modelo, kmAtual: e.kmAtualVeiculo },
      departamentoOrigem: e.departamentoOrigemNome,
      departamentoDestino: e.departamentoDestinoNome,
      responsavel: saida ? (e.saidaDesignadoPorNome ?? null) : (e.solicitanteNome ?? null),
      kmMinimo: saida ? e.kmAtualVeiculo : (e.saidaKm ?? e.kmAtualVeiculo),
      fotosExigidas: (modelo?.fotos ?? [])
        .filter((f) => f.obrigatoria)
        .map(({ posicao, rotulo, instrucao }) => ({ posicao, rotulo, instrucao })),
      perguntas: (modelo?.perguntas ?? []).map(({ codigo, rotulo }) => ({ codigo, rotulo })),
    };
  }

  // --- checklist de saída e de devolução ---------------------------------------------------

  async registrarChecklist(
    u: Autenticado,
    id: string,
    c: ChecklistEmprestimo,
    agora = new Date(),
  ): Promise<EmprestimoResposta> {
    const e = await this.carregar(id);
    const saida = c.etapa === 'saida';
    const situacao = transicao(e.situacao, saida ? 'checklist_saida' : 'checklist_devolucao');
    const executorId = saida ? e.saidaExecutorId : e.devolucaoExecutorId;
    if (!executorId || (!perfil(u).dev && u.condutorId !== executorId))
      throw new ForbiddenException(MSG.naoETarefa);

    const modelo = await this.checklists.modelo();
    if (!modelo) throw new ConflictException(MSG.semModelo);
    const kmMinimo = saida ? e.kmAtualVeiculo : (e.saidaKm ?? e.kmAtualVeiculo);
    const erros = validarChecklistEmprestimo({
      fotosExigidas: modelo.fotos.filter((f) => f.obrigatoria),
      fotosEnviadas: c.fotos.map((f) => f.posicao),
      km: c.km,
      kmMinimo,
      nivelCombustivel: c.nivelCombustivel,
      perguntas: modelo.perguntas,
      respostas: c.respostas,
    });
    if (erros.length || c.km == null || !c.nivelCombustivel) throw erroDeValidacao(erros);
    const km = c.km;
    const nivel = c.nivelCombustivel;

    const checklistId = await this.checklists.registrar(
      {
        veiculoId: e.veiculoId,
        condutorId: executorId,
        modeloId: modelo.id,
        km,
        respostas: c.respostas,
        observacoes: c.observacoes ?? null,
        fotos: c.fotos,
      },
      atorId(u),
      agora,
    );
    const problemas = problemasDoChecklist(modelo.perguntas, c.respostas);
    const nomeExecutor = primeiroNome(
      saida ? e.saidaExecutorNome : e.devolucaoExecutorNome,
      'executor',
    );

    if (saida) {
      const prevista = devolucaoPrevista(agora, e.dias);
      const posseId = await this.repo.abrirPosse({
        veiculoId: e.veiculoId,
        condutorId: e.condutorId,
        inicio: agora,
        kmInicio: km,
      });
      try {
        await this.mudar(e, {
          situacao,
          mudanca: {
            situacao,
            saidaChecklistId: checklistId,
            saidaKm: km,
            saidaNivelCombustivel: nivel,
            saidaProblemas: problemas,
            saidaEm: agora,
            devolucaoPrevistaEm: prevista,
            posseId,
          },
          texto: `Checklist de saída feito por ${nomeExecutor} · ${formatarKm(km)} km · combustível ${nivel}.`,
          u,
          agora,
        });
      } catch (erro) {
        await this.repo.fecharPosse(posseId, agora, km);
        throw erro;
      }
      await this.auditoria.registrar({
        atorId: atorId(u),
        acao: 'emprestimo.saida_registrada',
        entidade: 'emprestimo',
        entidadeId: e.id,
        dados: { checklistId, km, nivelCombustivel: nivel, posseId, problemas: problemas.length },
      });
      const depois = (await this.repo.porId(id))!;
      await this.avisar(u, depois, situacao, [
        ...solicitanteAviso(depois),
        { pessoaId: depois.condutorId, papel: 'condutor' },
      ]);
      return this.resposta(u, depois, () => false);
    }

    const diferenca = diferencaSaidaDevolucao(
      {
        km: e.saidaKm ?? kmMinimo,
        nivelCombustivel: e.saidaNivelCombustivel ?? nivel,
        problemas: e.saidaProblemas,
      },
      { km, nivelCombustivel: nivel, problemas },
    );
    await this.mudar(e, {
      situacao,
      mudanca: {
        situacao,
        devolucaoChecklistId: checklistId,
        devolucaoKm: km,
        devolucaoNivelCombustivel: nivel,
        devolucaoProblemas: problemas,
        devolvidoEm: agora,
        kmRodados: diferenca.kmRodados,
        problemasNovos: diferenca.problemasNovos,
      },
      texto: frase(
        `Checklist de devolução feito · ${formatarKm(diferenca.kmRodados)} km rodados · ` +
          (diferenca.problemasNovos.length
            ? `problema novo: ${diferenca.problemasNovos.join(', ')}`
            : 'sem problema novo'),
      ),
      u,
      agora,
    });
    if (e.posseId) await this.repo.fecharPosse(e.posseId, agora, km);
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'emprestimo.devolvido',
      entidade: 'emprestimo',
      entidadeId: e.id,
      dados: {
        checklistId,
        km,
        nivelCombustivel: nivel,
        kmRodados: diferenca.kmRodados,
        problemasNovos: diferenca.problemasNovos.length,
      },
    });
    const depois = (await this.repo.porId(id))!;
    const gestores = await this.repo.gestoresDasFiliais([depois.filialId]);
    await this.avisar(
      u,
      depois,
      situacao,
      [
        ...this.gestoresOrigem(gestores, depois),
        ...(await this.gestoresFrota()),
        ...solicitanteAviso(depois),
      ],
      {
        km_rodados: diferenca.kmRodados,
        combustivel: diferenca.combustivel,
        problemas_novos: diferenca.problemasNovos,
      },
    );
    return this.resposta(u, depois, () => false);
  }

  // --- cancelamento ------------------------------------------------------------------------

  async cancelar(u: Autenticado, id: string, agora = new Date()): Promise<EmprestimoResposta> {
    const e = await this.carregar(id);
    if (!podeCancelar(u, e)) throw new ForbiddenException(MSG.soQuemPediuCancela);
    const situacao = transicao(e.situacao, 'cancelar');
    await this.mudar(e, {
      situacao,
      mudanca: { situacao },
      texto: `Cancelado por ${primeiroNome(u.nome, 'Gestor')}.`,
      u,
      agora,
    });
    await this.auditoria.registrar({
      atorId: atorId(u),
      acao: 'emprestimo.cancelado',
      entidade: 'emprestimo',
      entidadeId: e.id,
      dados: { de: e.situacao, solicitante: ehSolicitante(u, e) },
    });
    const depois = (await this.repo.porId(id))!;
    const temGestor = await this.origensComGestor([depois]);
    return this.resposta(u, depois, temGestor);
  }

  // --- apoio -------------------------------------------------------------------------------

  private async mudar(
    e: EmprestimoLinha,
    m: {
      situacao: EmprestimoSituacao;
      mudanca: MudancaEmprestimo;
      texto: string;
      u: Autenticado;
      agora: Date;
    },
  ) {
    const ok = await this.repo.atualizar(e.id, e.situacao, m.mudanca, {
      atorId: atorId(m.u),
      situacao: m.situacao,
      texto: m.texto,
      ocorridoEm: m.agora,
    });
    if (!ok) throw new ConflictException(MSG.mudou);
  }

  private gestoresOrigem(gestores: GestorDeSetor[], e: EmprestimoLinha): Destinatario[] {
    return gestoresDoSetor(gestores, origem(e).filialId, origem(e).departamentoId).map((g) => ({
      pessoaId: g.pessoaId,
      papel: 'gestor_origem' as const,
    }));
  }

  private async gestoresFrota(): Promise<Destinatario[]> {
    return (await this.repo.gestoresFrota()).map((g) => ({
      pessoaId: g.pessoaId,
      papel: 'gestao_frota' as const,
    }));
  }

  /**
   * Avisos C1 da transição. Nunca lança: sem celular, audita `emprestimo.aviso_sem_telefone`;
   * falha do agente, `emprestimo.aviso_falhou` (sem telefone nem nome).
   */
  private async avisar(
    u: Autenticado,
    e: EmprestimoLinha,
    evento: string,
    destinatarios: Destinatario[],
    extras: Record<string, unknown> = {},
  ): Promise<void> {
    try {
      if (!destinatarios.length) return;
      const telefones = await this.repo.telefones([
        ...new Set(destinatarios.map((d) => d.pessoaId)),
      ]);
      const dados = {
        codigo: codigoEmprestimo(e.numero),
        situacao: e.situacao,
        situacao_rotulo: EMPRESTIMO_SITUACAO_ROTULOS[e.situacao],
        placa: e.placa,
        departamento_origem: e.departamentoOrigemNome,
        departamento_destino: e.departamentoDestinoNome,
        dias: e.dias,
        motivo: e.motivo,
        ...(e.motivoRecusa ? { motivo_recusa: e.motivoRecusa } : {}),
        ...(e.devolucaoPrevistaEm
          ? { devolucao_prevista: e.devolucaoPrevistaEm.toISOString() }
          : {}),
        ...extras,
      };
      const { itens, semTelefone } = montarAvisos(e.id, evento, destinatarios, telefones, dados);
      if (semTelefone.length) {
        await this.auditoria.registrar({
          atorId: atorId(u),
          acao: 'emprestimo.aviso_sem_telefone',
          entidade: 'emprestimo',
          entidadeId: e.id,
          dados: { evento, pessoaIds: semTelefone },
        });
      }
      if (!itens.length) return;
      try {
        await this.avisos.enviar(itens);
      } catch (erro) {
        const motivo = erro instanceof AgenteErro ? `HTTP ${erro.status}` : (erro as Error).name;
        this.log.warn(`avisos do empréstimo ${e.id} (${evento}) falharam: ${motivo}`);
        await this.auditoria.registrar({
          atorId: atorId(u),
          acao: 'emprestimo.aviso_falhou',
          entidade: 'emprestimo',
          entidadeId: e.id,
          dados: { evento, itens: itens.length, motivo },
        });
      }
    } catch (erro) {
      this.log.error(`avisos do empréstimo ${e.id} (${evento}): ${(erro as Error).name}`);
    }
  }
}
