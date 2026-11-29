import { can } from '@frota/auth';
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { UsuariosService } from '../auth/usuarios.service';
import { AuditoriaService } from '../core/auditoria.service';
import { EscopoRepositorio, type UsuarioAlvo } from './escopo.repositorio';
import { MAX_SETORES, MIN_SETORES, type MeEscopo, type Setor } from './escopo.schema';

export const MSG_SEM_SETOR = 'Escolha pelo menos um setor.';
export const MSG_SETOR_DESCONTINUADO = 'Setor descontinuado não pode ser escolhido.';
export const MSG_NAO_GESTOR = 'Só gestor de filial acompanha setores.';

/** Setores dos gestores: quem cuida dos cadastros (`veiculos:editar`) ou dos usuários. */
export function podeDefinirSetores(usuario: Autenticado): boolean {
  const perfil = { scopes: usuario.escopos, roles: usuario.papeis };
  return can(perfil, 'veiculos:editar') || can(perfil, 'usuarios:gerir');
}

const ehGestorFilial = (u: UsuarioAlvo) =>
  u.papel === 'gestor_filial' || u.papeisLogto.includes('gestor_filial');

@Injectable()
export class EscopoService {
  constructor(
    private readonly repo: EscopoRepositorio,
    private readonly usuarios: UsuariosService,
    private readonly auditoria: AuditoriaService,
  ) {}

  private exigirGestao(usuario: Autenticado) {
    if (!podeDefinirSetores(usuario)) {
      throw new ForbiddenException('Sem permissão: exige veiculos:editar ou usuarios:gerir.');
    }
  }

  /** Linha em `usuarios`; se ainda não existe (nunca entrou), sincroniza do Logto antes. */
  private async alvo(logtoId: string): Promise<UsuarioAlvo> {
    let alvo = await this.repo.usuarioPorLogtoId(logtoId);
    if (!alvo) {
      await this.usuarios.sincronizarUm(logtoId);
      alvo = await this.repo.usuarioPorLogtoId(logtoId);
    }
    if (!alvo) throw new NotFoundException('Usuário não encontrado.');
    return alvo;
  }

  gestoresFilial(filialId: string | undefined, usuario: Autenticado) {
    this.exigirGestao(usuario);
    return this.repo.gestoresFilial(filialId);
  }

  async setores(logtoId: string, usuario: Autenticado): Promise<Setor[]> {
    this.exigirGestao(usuario);
    return this.repo.setoresDoUsuario((await this.alvo(logtoId)).id);
  }

  /** PUT: 1 a 20 setores ativos, só para gestor de filial; substitui o conjunto e audita. */
  async definirSetores(
    logtoId: string,
    departamentoIds: string[],
    usuario: Autenticado,
  ): Promise<Setor[]> {
    this.exigirGestao(usuario);
    if (departamentoIds.length < MIN_SETORES) throw new UnprocessableEntityException(MSG_SEM_SETOR);
    if (departamentoIds.length > MAX_SETORES) {
      throw new UnprocessableEntityException(`Escolha no máximo ${MAX_SETORES} setores.`);
    }
    const alvo = await this.alvo(logtoId);
    if (!ehGestorFilial(alvo)) throw new UnprocessableEntityException(MSG_NAO_GESTOR);
    const encontrados = await this.repo.departamentosPorIds(departamentoIds);
    if (encontrados.length !== departamentoIds.length) {
      throw new UnprocessableEntityException('Setor não encontrado.');
    }
    if (encontrados.some((d) => !d.ativo)) {
      throw new UnprocessableEntityException(MSG_SETOR_DESCONTINUADO);
    }
    await this.repo.definirSetores(alvo.id, departamentoIds, atorId(usuario));
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'usuario.setores_definidos',
      entidade: 'usuario',
      entidadeId: alvo.id,
      dados: { departamentoIds },
    });
    // limpa o cache do JIT para o gestor ver a área nova
    await this.usuarios.sincronizarUm(logtoId);
    return this.repo.setoresDoUsuario(alvo.id);
  }

  /** GET /me/escopo: a área da sessão e as opções permitidas para o FiltroBar. */
  async meuEscopo(usuario: Autenticado): Promise<MeEscopo> {
    const escopo = escopoDaSessao(usuario);
    const [filiais, departamentos] = await Promise.all([
      this.repo.filiais(escopo.filialIds),
      this.repo.departamentos(escopo.departamentoIds),
    ]);
    return {
      empresaIds: escopo.empresaIds ?? null,
      filialIds: escopo.filialIds ?? null,
      departamentoIds: escopo.departamentoIds ?? null,
      filiais,
      departamentos,
    };
  }
}
