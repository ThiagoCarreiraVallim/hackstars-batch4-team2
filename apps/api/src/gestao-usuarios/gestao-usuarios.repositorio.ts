import { mascararCelular } from '@frota/auth';
import { PAPEIS, type Papel } from '@frota/domain';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { LogtoManagement, type UsuarioLogto } from '../auth/logto-management';
import type { FiltrosUsuarios, ListaUsuarios, UsuarioGerido } from './gestao-usuarios.schema';

export interface NovoUsuario {
  username: string;
  nome: string;
  email?: string;
  /** E.164; vai para o Logto só com dígitos (primaryPhone). */
  telefone?: string;
  senha: string;
}

/**
 * Usuários do Logto (fonte da verdade de login, papéis e suspensão). O service depende
 * desta abstração; nos testes, use o falso de `__fixtures__/gestao-usuarios.ts`.
 * Usuário inexistente: NotFoundException (404).
 */
export abstract class GestaoUsuariosRepositorio {
  abstract listar(filtros: FiltrosUsuarios): Promise<ListaUsuarios>;
  abstract buscar(id: string): Promise<UsuarioGerido>;
  abstract criar(novo: NovoUsuario): Promise<UsuarioGerido>;
  /** `email: null` remove o e-mail; `telefone: null` remove o WhatsApp do agente. */
  abstract alterar(id: string, dados: DadosAlterados): Promise<void>;
  abstract definirSenha(id: string, senha: string): Promise<void>;
  abstract definirSuspenso(id: string, suspenso: boolean): Promise<void>;
  /** Deixa o usuário com exatamente estes papéis. */
  abstract definirPapeis(id: string, papeis: readonly Papel[]): Promise<void>;
  abstract excluir(id: string): Promise<void>;
}

export interface DadosAlterados {
  nome?: string;
  email?: string | null;
  /** E.164 ou null. */
  telefone?: string | null;
}

/** O Logto guarda o telefone só com dígitos (5566999990001). */
export const paraLogto = (e164: string) => e164.replace(/\D/g, '');

const ehPapel = (nome: string): nome is Papel => (PAPEIS as readonly string[]).includes(nome);
const data = (ms: number | null | undefined) => (ms ? new Date(ms) : null);

/** Implementação sobre a Management API do Logto (o mesmo cliente do POST /auth/sincronizar). */
@Injectable()
export class GestaoUsuariosRepositorioLogto extends GestaoUsuariosRepositorio {
  constructor(private readonly logto: LogtoManagement) {
    super();
  }

  async listar(filtros: FiltrosUsuarios): Promise<ListaUsuarios> {
    const { usuarios, total } = await this.logto.buscarUsuarios(filtros);
    return { itens: await Promise.all(usuarios.map((u) => this.montar(u))), total };
  }

  async buscar(id: string): Promise<UsuarioGerido> {
    return this.montar(await this.logto.usuario(id));
  }

  async criar(novo: NovoUsuario): Promise<UsuarioGerido> {
    const criado = await this.logto.criarUsuario({
      username: novo.username,
      name: novo.nome,
      password: novo.senha,
      ...(novo.email ? { primaryEmail: novo.email } : {}),
      ...(novo.telefone ? { primaryPhone: paraLogto(novo.telefone) } : {}),
    });
    return this.montar(criado);
  }

  async alterar(id: string, dados: DadosAlterados): Promise<void> {
    const corpo: { name?: string; primaryEmail?: string | null; primaryPhone?: string | null } = {};
    if (dados.nome !== undefined) corpo.name = dados.nome;
    if (dados.email !== undefined) corpo.primaryEmail = dados.email;
    if (dados.telefone !== undefined) {
      corpo.primaryPhone = dados.telefone === null ? null : paraLogto(dados.telefone);
    }
    if (Object.keys(corpo).length > 0) await this.logto.alterarUsuario(id, corpo);
  }

  definirSenha(id: string, senha: string): Promise<void> {
    return this.logto.alterarSenha(id, senha);
  }

  definirSuspenso(id: string, suspenso: boolean): Promise<void> {
    return this.logto.definirSuspensao(id, suspenso);
  }

  /** Só adiciona e remove a diferença. */
  async definirPapeis(id: string, papeis: readonly Papel[]): Promise<void> {
    const [atuais, catalogo] = await Promise.all([
      this.logto.papeisCompletosDoUsuario(id),
      this.logto.catalogoDePapeis(),
    ]);
    const desejados = new Set<string>(papeis);
    const faltam = papeis.filter((p) => !atuais.some((a) => a.name === p));
    const sobram = atuais.filter((a) => !desejados.has(a.name));
    if (faltam.length > 0) {
      const porNome = new Map(catalogo.map((r) => [r.name, r.id]));
      const roleIds = faltam.map((nome) => {
        const roleId = porNome.get(nome);
        if (!roleId) {
          // configuração do tenant, não erro de quem chamou
          throw new ServiceUnavailableException(
            `Papel "${nome}" não existe no Logto. Rode pnpm logto:bootstrap.`,
          );
        }
        return roleId;
      });
      await this.logto.atribuirPapeis(id, roleIds);
    }
    for (const papel of sobram) await this.logto.removerPapel(id, papel.id);
  }

  excluir(id: string): Promise<void> {
    return this.logto.excluirUsuario(id);
  }

  private async montar(u: UsuarioLogto): Promise<UsuarioGerido> {
    const papeis = (await this.logto.papeisDoUsuario(u.id)).filter(ehPapel);
    return {
      id: u.id,
      username: u.username,
      nome: u.name,
      email: u.primaryEmail,
      telefone: u.primaryPhone ? mascararCelular(u.primaryPhone) : null,
      suspenso: u.isSuspended ?? false,
      papeis,
      ultimoAcessoEm: data(u.lastSignInAt),
      criadoEm: data(u.createdAt),
    };
  }
}
