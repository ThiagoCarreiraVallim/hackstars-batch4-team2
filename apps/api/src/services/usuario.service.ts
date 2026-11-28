import { scopesForRoles, type Role } from '@frota/auth';
import { HttpError } from '../lib/errors';
import type { RegistroAuditoria } from '../repositories/auditoria.repository';
import type {
  ListaUsuarios,
  NovoUsuario,
  Usuario,
  UsuarioRepository,
} from '../repositories/usuario.repository';

export interface CriarUsuarioDados extends NovoUsuario {
  papeis: Role[];
}

export interface AtualizarUsuarioDados {
  nome?: string;
  email?: string | null;
  senha?: string;
  suspenso?: boolean;
  papeis?: Role[];
}

type Repo = Pick<
  UsuarioRepository,
  | 'listar'
  | 'buscarPorId'
  | 'criar'
  | 'atualizar'
  | 'definirSenha'
  | 'definirSuspenso'
  | 'definirPapeis'
  | 'excluir'
>;

interface Auditoria {
  registrar(registro: RegistroAuditoria): Promise<void>;
}

/** Regras de gestão de usuários. `atorId` é o `sub` de quem faz a chamada. */
export class UsuarioService {
  constructor(
    private readonly repo: Repo,
    private readonly auditoria: Auditoria,
  ) {}

  listar(opts: { busca?: string; pagina: number; porPagina: number }): Promise<ListaUsuarios> {
    return this.repo.listar(opts);
  }

  buscarPorId(id: string): Promise<Usuario> {
    return this.repo.buscarPorId(id);
  }

  async criar(dados: CriarUsuarioDados, atorId: string): Promise<Usuario> {
    const { papeis, ...novo } = dados;
    const criado = await this.repo.criar(novo);
    if (papeis.length > 0) await this.repo.definirPapeis(criado.id, papeis);
    await this.registrar(atorId, 'usuario.criado', criado.id, {
      username: criado.username,
      papeis,
    });
    return this.repo.buscarPorId(criado.id);
  }

  async atualizar(id: string, dados: AtualizarUsuarioDados, atorId: string): Promise<Usuario> {
    await this.repo.buscarPorId(id); // 404 antes de qualquer alteração
    const proprio = id === atorId;
    if (proprio && dados.suspenso) {
      throw new HttpError(409, 'Você não pode suspender a própria conta');
    }
    if (proprio && dados.papeis && !scopesForRoles(dados.papeis).includes('usuarios:gerir')) {
      throw new HttpError(
        409,
        'Você não pode remover da própria conta o acesso à gestão de usuários',
      );
    }
    await this.repo.atualizar(id, { nome: dados.nome, email: dados.email });
    if (dados.senha) await this.repo.definirSenha(id, dados.senha);
    if (dados.suspenso !== undefined) await this.repo.definirSuspenso(id, dados.suspenso);
    if (dados.papeis) await this.repo.definirPapeis(id, dados.papeis);
    // só os nomes dos campos: a senha nunca entra na auditoria
    const { senha: _senha, ...resto } = dados;
    await this.registrar(atorId, 'usuario.atualizado', id, {
      campos: Object.keys(resto),
      senhaAlterada: !!dados.senha,
      ...(dados.papeis ? { papeis: dados.papeis } : {}),
      ...(dados.suspenso !== undefined ? { suspenso: dados.suspenso } : {}),
    });
    return this.repo.buscarPorId(id);
  }

  async excluir(id: string, atorId: string): Promise<void> {
    if (id === atorId) throw new HttpError(409, 'Você não pode excluir a própria conta');
    const usuario = await this.repo.buscarPorId(id);
    await this.repo.excluir(id);
    await this.registrar(atorId, 'usuario.excluido', id, { username: usuario.username });
  }

  private async registrar(
    atorId: string,
    acao: string,
    entidadeId: string,
    dados: Record<string, unknown>,
  ): Promise<void> {
    try {
      await this.auditoria.registrar({ atorId, acao, entidade: 'usuario', entidadeId, dados });
    } catch (error) {
      // a alteração no Logto já aconteceu: não derruba a resposta, mas deixa rastro no log
      console.error('Falha ao gravar audit_log', acao, entidadeId, error);
    }
  }
}
