import { can } from '@frota/auth';
import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { UsuariosService } from '../auth/usuarios.service';
import { AuditoriaService } from '../core/auditoria.service';
import { EscopoRepositorio } from './escopo.repositorio';
import {
  MAX_SETORES,
  type FiltrosGestores,
  type GestorFilialResposta,
  type MeEscopoResposta,
  type SetorResposta,
} from './escopo.schema';

@Injectable()
export class EscopoService {
  private readonly log = new Logger(EscopoService.name);

  constructor(
    private readonly repo: EscopoRepositorio,
    private readonly auditoria: AuditoriaService,
    private readonly usuarios: UsuariosService,
  ) {}

  /** Quem edita cadastros (`veiculos:editar`) ou gere usuários (`usuarios:gerir`). */
  private exigirPermissao(usuario: Autenticado) {
    const quem = { scopes: usuario.escopos, roles: usuario.papeis };
    if (!can(quem, 'veiculos:editar') && !can(quem, 'usuarios:gerir')) {
      throw new ForbiddenException('Seu perfil não tem permissão para ver ou alterar setores.');
    }
  }

  async gestoresFilial(
    filtros: FiltrosGestores,
    usuario: Autenticado,
  ): Promise<GestorFilialResposta[]> {
    this.exigirPermissao(usuario);
    return this.repo.gestoresFilial(filtros.filialId);
  }

  async setoresDoUsuario(logtoId: string, usuario: Autenticado): Promise<SetorResposta[]> {
    this.exigirPermissao(usuario);
    const alvo = await this.repo.usuarioPorLogtoId(logtoId);
    if (!alvo) throw new NotFoundException('Usuário não encontrado.');
    return this.repo.setoresDoUsuario(alvo.id);
  }

  async definirSetores(
    logtoId: string,
    departamentoIds: string[],
    usuario: Autenticado,
  ): Promise<SetorResposta[]> {
    this.exigirPermissao(usuario);
    const ids = [...new Set(departamentoIds)];
    if (ids.length === 0) throw new UnprocessableEntityException('Escolha pelo menos um setor.');
    if (ids.length > MAX_SETORES) {
      throw new UnprocessableEntityException(`Escolha no máximo ${MAX_SETORES} setores.`);
    }

    let alvo = await this.repo.usuarioPorLogtoId(logtoId);
    if (!alvo) {
      await this.usuarios.sincronizarUm(logtoId);
      alvo = await this.repo.usuarioPorLogtoId(logtoId);
    }
    if (!alvo) throw new NotFoundException('Usuário não encontrado.');
    if (alvo.papel !== 'gestor_filial' && !alvo.papeisLogto.includes('gestor_filial')) {
      throw new UnprocessableEntityException('Só gestor de filial acompanha setores.');
    }

    const achados = await this.repo.departamentosPorIds(ids);
    if (achados.length !== ids.length) {
      throw new UnprocessableEntityException('Setor não encontrado.');
    }
    if (achados.some((d) => !d.ativo)) {
      throw new UnprocessableEntityException('Setor descontinuado não pode ser escolhido.');
    }

    await this.repo.substituirSetores(alvo.id, ids, atorId(usuario));
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'usuario.setores_definidos',
      entidade: 'usuario',
      entidadeId: alvo.id,
      dados: { departamentoIds: ids },
    });
    // limpa o cache do usuário; a gravação já foi feita, então falha do Logto não desfaz nada
    await this.usuarios.sincronizarUm(logtoId).catch(() => {
      this.log.warn(
        'Não foi possível sincronizar o usuário com o Logto depois de mudar os setores.',
      );
    });
    return this.repo.setoresDoUsuario(alvo.id);
  }

  /** Escopo da sessão e as opções permitidas (`null` = sem restrição). */
  async meuEscopo(usuario: Autenticado): Promise<MeEscopoResposta> {
    const escopo = escopoDaSessao(usuario);
    const [filiais, departamentos] = await Promise.all([
      this.repo.opcoesFiliais(escopo.filialIds),
      this.repo.opcoesDepartamentos(escopo.departamentoIds),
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
