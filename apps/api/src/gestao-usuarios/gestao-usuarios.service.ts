import { scopesForRoles } from '@frota/auth';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { UsuariosService } from '../auth/usuarios.service';
import { AuditoriaService } from '../core/auditoria.service';
import { finalTelefone } from '../pessoas/pessoas.service';
import { GestaoUsuariosRepositorio } from './gestao-usuarios.repositorio';
import type {
  AtualizarUsuario,
  CriarUsuario,
  FiltrosUsuarios,
  ListaUsuarios,
  UsuarioGerido,
} from './gestao-usuarios.schema';

/**
 * Gestão de usuários do Logto (escopo `usuarios:gerir`): criar, alterar, suspender, trocar
 * senha e papéis, excluir. Toda alteração vai para o audit_log (sem senha) e é refletida na
 * tabela `usuarios` pela mesma sincronização do POST /auth/sincronizar.
 */
@Injectable()
export class GestaoUsuariosService {
  private readonly log = new Logger(GestaoUsuariosService.name);

  constructor(
    private readonly repo: GestaoUsuariosRepositorio,
    private readonly auditoria: AuditoriaService,
    private readonly usuarios: UsuariosService,
  ) {}

  listar(filtros: FiltrosUsuarios): Promise<ListaUsuarios> {
    return this.repo.listar(filtros);
  }

  buscar(id: string): Promise<UsuarioGerido> {
    return this.repo.buscar(id);
  }

  async criar(dados: CriarUsuario, ator: Autenticado): Promise<UsuarioGerido> {
    const { papeis, ...novo } = dados;
    if (novo.telefone) await this.conferirWhatsapp(novo.telefone);
    const criado = await this.repo.criar(novo);
    if (papeis.length > 0) await this.repo.definirPapeis(criado.id, papeis);
    if (novo.telefone) await this.registrarTelefone(ator, criado.id, novo.telefone);
    await this.depoisDeAlterar(ator, 'usuario.criado', criado.id, {
      username: criado.username,
      papeis,
    });
    return this.repo.buscar(criado.id);
  }

  async atualizar(id: string, dados: AtualizarUsuario, ator: Autenticado): Promise<UsuarioGerido> {
    await this.repo.buscar(id); // 404 antes de qualquer alteração
    const proprio = id === ator.logtoId;
    if (proprio && dados.suspenso) {
      throw new ConflictException('Você não pode suspender a própria conta.');
    }
    if (proprio && dados.papeis && !scopesForRoles(dados.papeis).includes('usuarios:gerir')) {
      throw new ConflictException(
        'Você não pode remover da própria conta o acesso à gestão de usuários.',
      );
    }
    if (dados.telefone) await this.conferirWhatsapp(dados.telefone, id);
    await this.repo.alterar(id, { nome: dados.nome, email: dados.email, telefone: dados.telefone });
    if (dados.telefone !== undefined) await this.registrarTelefone(ator, id, dados.telefone);
    if (dados.senha) await this.repo.definirSenha(id, dados.senha);
    if (dados.suspenso !== undefined) await this.repo.definirSuspenso(id, dados.suspenso);
    if (dados.papeis) await this.repo.definirPapeis(id, dados.papeis);
    // só os nomes dos campos: a senha e o telefone nunca entram em claro na auditoria
    const { senha, ...resto } = dados;
    await this.depoisDeAlterar(ator, 'usuario.atualizado', id, {
      campos: Object.keys(resto),
      senhaAlterada: Boolean(senha),
      ...(dados.papeis ? { papeis: dados.papeis } : {}),
      ...(dados.suspenso !== undefined ? { suspenso: dados.suspenso } : {}),
    });
    return this.repo.buscar(id);
  }

  async excluir(id: string, ator: Autenticado): Promise<void> {
    if (id === ator.logtoId) throw new ConflictException('Você não pode excluir a própria conta.');
    const usuario = await this.repo.buscar(id);
    await this.repo.excluir(id);
    // a linha em `usuarios` fica: guarda vínculos e o histórico da auditoria
    await this.registrar(ator, 'usuario.excluido', id, { username: usuario.username });
  }

  private async depoisDeAlterar(
    ator: Autenticado,
    acao: string,
    logtoId: string,
    dados: Record<string, unknown>,
  ): Promise<void> {
    await this.registrar(ator, acao, logtoId, dados);
    try {
      await this.usuarios.sincronizarUm(logtoId);
    } catch (erro) {
      // o Logto já mudou: a tabela local se acerta no próximo acesso ou sincronização
      this.log.warn(`Falha ao sincronizar ${logtoId} em usuarios: ${String(erro)}`);
    }
  }

  /** 409 se outro usuário ativo já usa o número (o Logto também recusa repetido). */
  private async conferirWhatsapp(telefone: string, excetoLogtoId?: string): Promise<void> {
    if (await this.usuarios.whatsappEmUso(telefone, excetoLogtoId)) {
      throw new ConflictException('Este WhatsApp já é de outro usuário ativo.');
    }
  }

  /** `usuario.telefone_alterado` com só os 4 últimos dígitos (LGPD); null = removido. */
  private registrarTelefone(ator: Autenticado, logtoId: string, telefone: string | null) {
    return this.registrar(ator, 'usuario.telefone_alterado', logtoId, {
      final: telefone ? finalTelefone(telefone) : null,
      removido: telefone === null,
    });
  }

  /** `entidadeId` = id do Logto (os usuários geridos aqui vivem lá). */
  private async registrar(
    ator: Autenticado,
    acao: string,
    logtoId: string,
    dados: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.auditoria.registrar({
        atorId: atorId(ator),
        acao,
        entidade: 'usuario',
        entidadeId: logtoId,
        dados,
      });
    } catch (erro) {
      // a alteração no Logto já aconteceu: não derruba a resposta, mas deixa rastro no log
      this.log.error(`Falha ao gravar audit_log ${acao} ${logtoId}: ${String(erro)}`);
    }
  }
}
