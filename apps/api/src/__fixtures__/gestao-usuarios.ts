import { mascararCelular } from '@frota/auth';
import type { Papel } from '@frota/domain';
import { ConflictException, NotFoundException } from '@nestjs/common';
import {
  GestaoUsuariosRepositorio,
  type DadosAlterados,
  type NovoUsuario,
} from '../gestao-usuarios/gestao-usuarios.repositorio';
import type { FiltrosUsuarios, UsuarioGerido } from '../gestao-usuarios/gestao-usuarios.schema';

/** Logto em memória para testes do service e HTTP da gestão de usuários. */
export class GestaoUsuariosRepositorioFalso extends GestaoUsuariosRepositorio {
  readonly usuarios: UsuarioGerido[] = [];
  readonly senhas = new Map<string, string>();
  /** Chamadas de escrita, na ordem (ex.: `papeis:u1`). */
  readonly escritas: string[] = [];

  semear(...usuarios: Partial<UsuarioGerido>[]): this {
    for (const u of usuarios) {
      this.usuarios.push({
        id: `u${this.usuarios.length + 1}`,
        username: null,
        nome: null,
        email: null,
        telefone: null,
        suspenso: false,
        papeis: [],
        ultimoAcessoEm: null,
        criadoEm: new Date('2026-11-01T12:00:00Z'),
        ...u,
      });
    }
    return this;
  }

  private achar(id: string): UsuarioGerido {
    const u = this.usuarios.find((x) => x.id === id);
    if (!u) throw new NotFoundException('Usuário não encontrado.');
    return u;
  }

  async listar({ busca, pagina, porPagina }: FiltrosUsuarios) {
    const termo = busca?.toLowerCase();
    const filtrados = this.usuarios.filter(
      (u) => !termo || [u.username, u.nome, u.email].some((v) => v?.toLowerCase().includes(termo)),
    );
    const inicio = (pagina - 1) * porPagina;
    return {
      itens: filtrados.slice(inicio, inicio + porPagina).map((u) => ({ ...u })),
      total: filtrados.length,
    };
  }

  async buscar(id: string) {
    return { ...this.achar(id) };
  }

  async criar(novo: NovoUsuario) {
    if (this.usuarios.some((u) => u.username === novo.username)) {
      throw new ConflictException('Nome de usuário já em uso.');
    }
    this.semear({
      username: novo.username,
      nome: novo.nome,
      email: novo.email ?? null,
      telefone: novo.telefone ? mascararCelular(novo.telefone) : null,
    });
    const criado = this.usuarios.at(-1)!;
    this.senhas.set(criado.id, novo.senha);
    this.escritas.push(`criar:${criado.id}`);
    return { ...criado };
  }

  async alterar(id: string, dados: DadosAlterados) {
    const u = this.achar(id);
    if (dados.nome !== undefined) u.nome = dados.nome;
    if (dados.email !== undefined) u.email = dados.email;
    if (dados.telefone !== undefined) {
      u.telefone = dados.telefone ? mascararCelular(dados.telefone) : null;
    }
    this.escritas.push(`alterar:${id}`);
  }

  async definirSenha(id: string, senha: string) {
    this.achar(id);
    this.senhas.set(id, senha);
    this.escritas.push(`senha:${id}`);
  }

  async definirSuspenso(id: string, suspenso: boolean) {
    this.achar(id).suspenso = suspenso;
    this.escritas.push(`suspenso:${id}`);
  }

  async definirPapeis(id: string, papeis: readonly Papel[]) {
    this.achar(id).papeis = [...papeis];
    this.escritas.push(`papeis:${id}`);
  }

  async excluir(id: string) {
    this.achar(id);
    this.usuarios.splice(
      this.usuarios.findIndex((u) => u.id === id),
      1,
    );
    this.escritas.push(`excluir:${id}`);
  }
}
