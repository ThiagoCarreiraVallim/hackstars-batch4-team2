import type { VerifiedToken } from '@frota/auth';
import { PAPEIS, somenteDigitos, variantesTelefoneE164, type Papel } from '@frota/domain';
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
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

/** Só os papéis que o sistema conhece (`PAPEIS` do domínio). */
export function papeisConhecidos(papeis: readonly string[]): Papel[] {
  return papeis.filter((r): r is Papel => (PAPEIS as readonly string[]).includes(r));
}

const CACHE_MS = 60_000;
/** Grava `ultimo_acesso_em` no máximo a cada 5 min por usuário. */
const ACESSO_MS = 5 * 60_000;
/** Papéis lidos do Logto valem 1 h; lista vazia vale só 5 min (#126). */
const PAPEIS_MS = 60 * 60_000;
const PAPEIS_VAZIOS_MS = 5 * 60_000;
/** Prazo da Management API no caminho da requisição: estourou, segue com o que tem. */
const PRAZO_LOGTO_MS = 3_000;

/** Hora de reler os papéis no Logto? Nunca sincronizado, vazio há 5 min ou cheio há 1 h. */
export function papeisVencidos(
  u: Pick<Usuario, 'papeisLogto' | 'sincronizadoEm'>,
  agora: Date,
): boolean {
  if (!u.sincronizadoEm) return true;
  const idade = agora.getTime() - u.sincronizadoEm.getTime();
  return idade > (u.papeisLogto.length ? PAPEIS_MS : PAPEIS_VAZIOS_MS);
}

function mesmosPapeis(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((p) => b.includes(p));
}

function comPrazo<T>(promessa: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const prazo = new Promise<never>((_, rejeitar) => {
    timer = setTimeout(() => rejeitar(new Error(`sem resposta em ${ms} ms`)), ms);
  });
  return Promise.race([promessa, prazo]).finally(() => clearTimeout(timer));
}

export type SituacaoPapeis = 'a_corrigir' | 'corrigido' | 'sem_papel_no_logto' | 'falhou';

/** Resultado do comando usuarios:sincronizar-papeis. */
export interface CorrecaoPapeis {
  aplicado: boolean;
  itens: { logtoId: string; nome: string | null; papeis: Papel[]; situacao: SituacaoPapeis }[];
}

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
  private readonly log = new Logger(UsuariosService.name);

  constructor(
    private readonly repo: UsuariosRepositorio,
    private readonly logto: LogtoManagement,
    private readonly auditoria: AuditoriaService,
  ) {}

  /**
   * Sincronização JIT: garante a linha em `usuarios` para o token verificado. O access token
   * do Logto não traz `roles` (#126): os papéis vêm da Management API no primeiro acesso e
   * são relidos quando vencem (`papeisVencidos`), sem apagar nada se o Logto falhar.
   */
  async garantir(token: VerifiedToken, agora = new Date()): Promise<Autenticado> {
    const papeis = papeisConhecidos(token.roles);
    const emCache = this.cache.get(token.sub);
    let usuario = emCache && emCache.ate > agora.getTime() ? emCache.usuario : null;

    if (!usuario) {
      const salvo = await this.repo.porLogtoId(token.sub);
      usuario = salvo
        ? await this.ressincronizarSeVencido(salvo, agora)
        : await this.criarNoPrimeiroAcesso(token.sub, papeis, agora);
    }
    if (!usuario.ultimoAcessoEm || agora.getTime() - usuario.ultimoAcessoEm.getTime() > ACESSO_MS) {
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

  private async criarNoPrimeiroAcesso(logtoId: string, papeisDoToken: Papel[], agora: Date) {
    // o access token não traz e-mail, nome nem papéis: busca no Logto se houver credencial M2M
    const [detalhes, papeisDoLogto] = await Promise.all([
      this.logto.configurado ? this.logto.usuario(logtoId).catch(() => null) : null,
      this.papeisDoLogto(logtoId),
    ]);
    const papeis = papeisDoLogto ?? papeisDoToken;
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
        // sem os papéis do Logto, fica null para o próximo acesso tentar de novo
        sincronizadoEm: papeisDoLogto ? agora : null,
      },
      agora,
    );
    await this.auditoria.registrar({
      atorId: logtoId,
      acao: 'usuario.criado',
      entidade: 'usuario',
      entidadeId: usuario.id,
      origem: 'sistema',
      dados: {
        jit: true,
        papel: usuario.papel,
        papeisDe: papeisDoLogto ? 'logto' : 'token',
        vinculadoAoCadastro: Boolean(condutor),
      },
    });
    return usuario;
  }

  /** Papéis da pessoa na Management API. `null` = sem M2M ou o Logto falhou (não mexa). */
  private async papeisDoLogto(logtoId: string): Promise<Papel[] | null> {
    if (!this.logto.configurado) return null;
    try {
      return papeisConhecidos(await comPrazo(this.logto.papeisDoUsuario(logtoId), PRAZO_LOGTO_MS));
    } catch (erro) {
      this.log.warn(`papéis de ${logtoId} no Logto indisponíveis: ${(erro as Error).message}`);
      return null;
    }
  }

  private async ressincronizarSeVencido(usuario: Usuario, agora: Date): Promise<Usuario> {
    if (!papeisVencidos(usuario, agora)) return usuario;
    const papeis = await this.papeisDoLogto(usuario.logtoId);
    return papeis ? this.gravarPapeis(usuario, papeis, agora, 'sistema') : usuario;
  }

  /** Grava papéis já lidos do Logto; se mudaram, audita `usuario.papeis_alterados`. */
  private async gravarPapeis(
    usuario: Usuario,
    papeis: Papel[],
    agora: Date,
    ator: string,
  ): Promise<Usuario> {
    const papel = papelPrincipal(papeis);
    const antes = { papel: usuario.papel, papeis: usuario.papeisLogto };
    const mudou = antes.papel !== papel || !mesmosPapeis(antes.papeis, papeis);
    await this.repo.atualizarPapeis(usuario.id, {
      papel,
      papeisLogto: papeis,
      sincronizadoEm: agora,
    });
    if (mudou) {
      await this.auditoria.registrar({
        atorId: ator,
        acao: 'usuario.papeis_alterados',
        entidade: 'usuario',
        entidadeId: usuario.id,
        origem: 'sistema',
        dados: { antes, depois: { papel, papeis } },
      });
    }
    this.cache.delete(usuario.logtoId);
    return { ...usuario, papel, papeisLogto: papeis, sincronizadoEm: agora };
  }

  /**
   * Relê os papéis de quem já está em `usuarios` (webhook PostSignIn do Logto). Não lança:
   * sem a linha, sem M2M ou com o Logto fora, não muda nada e devolve `null`.
   */
  async ressincronizarPapeis(logtoId: string, agora = new Date()): Promise<Usuario | null> {
    const usuario = await this.repo.porLogtoId(logtoId);
    if (!usuario) return null;
    const papeis = await this.papeisDoLogto(logtoId);
    return papeis ? this.gravarPapeis(usuario, papeis, agora, 'sistema') : null;
  }

  /**
   * Comando `usuarios:sincronizar-papeis` (#126): relê no Logto os papéis de quem está com
   * `papeis_logto = []`. Dry-run por padrão; com `aplicar`, grava e audita.
   */
  async corrigirPapeisVazios(opcoes: {
    aplicar: boolean;
    ator?: string;
    agora?: Date;
  }): Promise<CorrecaoPapeis> {
    if (!this.logto.configurado) {
      throw new ServiceUnavailableException(
        'Sem credencial M2M do Logto: configure LOGTO_M2M_APP_ID e LOGTO_M2M_APP_SECRET.',
      );
    }
    const { aplicar, ator = 'sistema', agora = new Date() } = opcoes;
    const itens: CorrecaoPapeis['itens'] = [];
    for (const u of await this.repo.semPapeis()) {
      const papeis = await this.papeisDoLogto(u.logtoId);
      let situacao: SituacaoPapeis;
      if (!papeis) situacao = 'falhou';
      else if (!papeis.length) situacao = 'sem_papel_no_logto';
      else if (aplicar) {
        await this.gravarPapeis(u, papeis, agora, ator);
        situacao = 'corrigido';
      } else situacao = 'a_corrigir';
      itens.push({ logtoId: u.logtoId, nome: u.nome, papeis: papeis ?? [], situacao });
    }
    return { aplicado: aplicar, itens };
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
    const papeis = papeisConhecidos(papeisLogto);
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
