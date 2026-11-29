import type { VerifiedToken } from '@frota/auth';
import { PAPEIS, somenteDigitos, variantesTelefoneE164, type Papel } from '@frota/domain';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { AuditoriaService } from '../core/auditoria.service';
import { LogtoManagement, type UsuarioLogto } from './logto-management';
import type { Autenticado } from './usuario-atual';
import { UsuariosRepositorio, type Usuario } from './usuarios.repositorio';

/**
 * Quando a pessoa tem mais de um papel, vale o de maior alcance. Papel legado do #127
 * (admin_ti, financeiro, prestador) não conta: o script infra/logto/migrar-papeis.ts troca no Logto.
 */
const PRIORIDADE_PAPEIS: readonly Papel[] = [
  'gestao_frota',
  'diretoria',
  'gestor_filial',
  'condutor',
];

export function papelPrincipal(papeis: readonly string[]): Papel | null {
  return PRIORIDADE_PAPEIS.find((p) => papeis.includes(p)) ?? null;
}

const CACHE_MS = 60_000;
/** Grava `ultimo_acesso_em` no máximo a cada 5 min por usuário. */
const ACESSO_MS = 5 * 60_000;

function dadosDoLogto(u: UsuarioLogto | null) {
  return {
    email: u?.primaryEmail ?? null,
    nome: u?.name ?? u?.username ?? null,
    telefone: u?.primaryPhone ? somenteDigitos(u.primaryPhone) : null,
  };
}

@Injectable()
export class UsuariosService {
  private readonly cache = new Map<string, { usuario: Usuario; ate: number }>();

  constructor(
    private readonly repo: UsuariosRepositorio,
    private readonly logto: LogtoManagement,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Sincronização JIT: garante a linha em `usuarios` para o token verificado. */
  async garantir(token: VerifiedToken, agora = new Date()): Promise<Autenticado> {
    const papeis = token.roles.filter((r) => (PAPEIS as readonly string[]).includes(r));
    const emCache = this.cache.get(token.sub);
    let usuario = emCache && emCache.ate > agora.getTime() ? emCache.usuario : null;

    usuario ??= await this.repo.porLogtoId(token.sub);
    if (!usuario) {
      usuario = await this.criarNoPrimeiroAcesso(token.sub, papeis, agora);
    } else if (
      !usuario.ultimoAcessoEm ||
      agora.getTime() - usuario.ultimoAcessoEm.getTime() > ACESSO_MS
    ) {
      await this.repo.registrarAcesso(usuario.id, agora);
      usuario = { ...usuario, ultimoAcessoEm: agora };
    }
    this.cache.set(token.sub, { usuario, ate: agora.getTime() + CACHE_MS });

    const todosPapeis = papeis.length ? papeis : usuario.papeisLogto;
    return {
      tipo: 'pessoa',
      usuarioId: usuario.id,
      logtoId: usuario.logtoId,
      nome: usuario.nome,
      email: usuario.email,
      trocarSenha: usuario.trocarSenha ?? false,
      papel: papelPrincipal(todosPapeis) ?? usuario.papel,
      papeis: todosPapeis,
      escopos: token.scopes,
      condutorId: usuario.condutorId,
      filialId: usuario.filialId,
      departamentoIds: await this.repo.departamentosDoUsuario(usuario.id),
    };
  }

  private async criarNoPrimeiroAcesso(logtoId: string, papeis: string[], agora: Date) {
    // o access token não traz e-mail nem nome: busca no Logto se houver credencial M2M
    const detalhes = this.logto.configurado
      ? await this.logto.usuario(logtoId).catch(() => null)
      : null;
    const contato = dadosDoLogto(detalhes);
    const condutor = await this.repo.condutorPorContato({
      ...contato,
      username: detalhes?.username,
    });
    const usuario = await this.repo.salvarDoLogto(
      {
        logtoId,
        ...contato,
        papel: papelPrincipal(papeis),
        papeisLogto: papeis,
        condutorId: condutor?.id ?? null,
        filialId: condutor?.filialId ?? null,
        sincronizadoEm: detalhes ? agora : null,
      },
      agora,
    );
    await this.auditoria.registrar({
      atorId: logtoId,
      acao: 'usuario.criado',
      entidade: 'usuario',
      entidadeId: usuario.id,
      origem: 'sistema',
      dados: { jit: true, papel: usuario.papel, vinculadoAoCadastro: Boolean(condutor) },
    });
    return usuario;
  }

  /**
   * WhatsApp do agente (#100): outro usuário ativo já tem este número (com ou sem o nono
   * dígito)? `excetoLogtoId` = o próprio, na alteração.
   */
  whatsappEmUso(telefoneE164: string, excetoLogtoId?: string): Promise<boolean> {
    const digitos = variantesTelefoneE164(telefoneE164).map((t) => t.replace(/^\+/, ''));
    return this.repo.outroAtivoComTelefone(digitos, excetoLogtoId);
  }

  /** POST /auth/sincronizar: importa todos os usuários do Logto (Management API). */
  async sincronizarDoLogto(ator: string, agora = new Date()): Promise<{ sincronizados: number }> {
    if (!this.logto.configurado) {
      throw new ServiceUnavailableException(
        'Sincronização indisponível: configure LOGTO_M2M_APP_ID e LOGTO_M2M_APP_SECRET.',
      );
    }
    const lista = await this.logto.listarUsuarios();
    for (const u of lista) {
      await this.gravarDoLogto(u, await this.logto.papeisDoUsuario(u.id), agora);
    }
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'usuarios.sincronizados',
      entidade: 'usuario',
      origem: 'api',
      dados: { total: lista.length },
    });
    return { sincronizados: lista.length };
  }

  /**
   * Atualiza `usuarios` com o estado atual de uma pessoa no Logto (usado pela gestão de
   * usuários depois de criar ou alterar). Sem credencial M2M, não faz nada.
   */
  async sincronizarUm(logtoId: string, agora = new Date()): Promise<void> {
    if (!this.logto.configurado) return;
    const [u, papeis] = await Promise.all([
      this.logto.usuario(logtoId),
      this.logto.papeisDoUsuario(logtoId),
    ]);
    await this.gravarDoLogto(u, papeis, agora);
  }

  /** Upsert em `usuarios` a partir do Logto, vinculando ao cadastro único quando achar. */
  private async gravarDoLogto(u: UsuarioLogto, papeisLogto: string[], agora: Date) {
    const papeis = papeisLogto.filter((r) => (PAPEIS as readonly string[]).includes(r));
    const contato = dadosDoLogto(u);
    const condutor = await this.repo.condutorPorContato({ ...contato, username: u.username });
    await this.repo.salvarDoLogto({
      logtoId: u.id,
      ...contato,
      papel: papelPrincipal(papeis),
      papeisLogto: papeis,
      condutorId: condutor?.id ?? null,
      filialId: condutor?.filialId ?? null,
      sincronizadoEm: agora,
      ...(u.isSuspended === undefined ? {} : { ativo: !u.isSuspended }),
    });
    this.cache.delete(u.id);
  }
}
