import { condutorIdDoUsername } from '@frota/auth';
import type { DadosUsuario, PapeisUsuario, Usuario } from '../auth/usuarios.repositorio';
import { UsuariosRepositorio } from '../auth/usuarios.repositorio';

/** Repositório em memória para testes de service e de e2e sem banco. */
export class UsuariosRepositorioFalso extends UsuariosRepositorio {
  readonly linhas: Usuario[] = [];
  readonly condutores: { id: string; filialId: string; email?: string; telefone?: string }[] = [];
  acessos = 0;
  /** C4: usuarioId → setores. */
  readonly setores = new Map<string, string[]>();

  async porLogtoId(logtoId: string) {
    return this.linhas.find((u) => u.logtoId === logtoId) ?? null;
  }

  async porId(id: string) {
    return this.linhas.find((u) => u.id === id) ?? null;
  }

  async salvarDoLogto(dados: DadosUsuario, acessoEm?: Date) {
    const existente = this.linhas.find((u) => u.logtoId === dados.logtoId);
    const agora = new Date();
    if (existente) {
      Object.assign(existente, { ...dados, condutorId: existente.condutorId ?? dados.condutorId });
      return existente;
    }
    const novo: Usuario = {
      id: `00000000-0000-4000-8000-${String(this.linhas.length + 1).padStart(12, '0')}`,
      logtoId: dados.logtoId,
      email: dados.email ?? null,
      nome: dados.nome ?? null,
      telefone: dados.telefone ?? null,
      papel: dados.papel ?? null,
      papeisLogto: dados.papeisLogto ?? [],
      condutorId: dados.condutorId ?? null,
      filialId: dados.filialId ?? null,
      ativo: dados.ativo ?? true,
      ultimoAcessoEm: acessoEm ?? null,
      sincronizadoEm: dados.sincronizadoEm ?? null,
      trocarSenha: dados.trocarSenha ?? false,
      senhaTrocadaEm: dados.senhaTrocadaEm ?? null,
      bloqueadoAte: dados.bloqueadoAte ?? null,
      agenteConsentimentoEm: dados.agenteConsentimentoEm ?? null,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    this.linhas.push(novo);
    return novo;
  }

  async registrarAcesso(id: string, quando: Date) {
    this.acessos++;
    const u = this.linhas.find((x) => x.id === id);
    if (u) u.ultimoAcessoEm = quando;
  }

  async atualizarPapeis(id: string, dados: PapeisUsuario) {
    const u = this.linhas.find((x) => x.id === id);
    if (u) Object.assign(u, dados);
  }

  async semPapeis() {
    return this.linhas.filter((u) => u.ativo && u.papeisLogto.length === 0);
  }

  async condutorPorContato({
    email,
    telefone,
    username,
  }: {
    email?: string | null;
    telefone?: string | null;
    username?: string | null;
  }) {
    const porId = condutorIdDoUsername(username);
    const c = this.condutores.find(
      (x) =>
        (porId && x.id === porId) ||
        (email && x.email === email) ||
        (telefone && x.telefone === telefone),
    );
    return c ? { id: c.id, filialId: c.filialId } : null;
  }

  async departamentosDoUsuario(usuarioId: string) {
    return this.setores.get(usuarioId) ?? [];
  }

  async outroAtivoComTelefone(digitos: string[], excetoLogtoId?: string) {
    return this.linhas.some(
      (u) =>
        u.ativo &&
        u.logtoId !== excetoLogtoId &&
        u.telefone !== null &&
        digitos.includes(u.telefone.replace(/\D/g, '')),
    );
  }
}
