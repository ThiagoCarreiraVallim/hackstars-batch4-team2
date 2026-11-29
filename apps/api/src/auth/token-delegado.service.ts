import { scopesForRoles } from '@frota/auth';
import { PAPEIS } from '@frota/domain';
import {
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { Config } from '../config/config';
import { AuditoriaService } from '../core/auditoria.service';
import { CONFIG } from '../core/tokens';
import { AssinadorDelegado, VALIDADE_DELEGADO_S, type Delegacao } from './token-delegado';
import { atorId, type Autenticado } from './usuario-atual';
import { papelPrincipal } from './usuarios.service';
import { UsuariosRepositorio } from './usuarios.repositorio';

export interface TokenDelegadoEmitido {
  token: string;
  tipo: 'Bearer';
  expiraEm: Date;
  expiraEmSegundos: number;
  usuario: {
    id: string;
    nome: string | null;
    papel: Autenticado['papel'];
    filialId: string | null;
    departamentoIds: string[];
  };
}

/** POST /auth/token-delegado: só o token de serviço do agente emite. */
@Injectable()
export class TokenDelegadoService {
  private readonly assinador: AssinadorDelegado;

  constructor(
    private readonly repo: UsuariosRepositorio,
    private readonly auditoria: AuditoriaService,
    @Inject(CONFIG) config: Config,
  ) {
    this.assinador = new AssinadorDelegado(config.API_SERVICE_TOKEN);
  }

  async emitir(
    usuarioId: string,
    solicitante: Autenticado,
    agora = new Date(),
  ): Promise<TokenDelegadoEmitido> {
    if (solicitante.tipo !== 'servico') {
      throw new ForbiddenException('Só o token de serviço do agente emite token delegado.');
    }
    const u = await this.repo.porId(usuarioId);
    if (!u) throw new NotFoundException('Usuário não encontrado.');
    if (!u.ativo) throw new UnprocessableEntityException('Usuário inativo.');
    const papeis = u.papeisLogto.filter((p) => (PAPEIS as readonly string[]).includes(p));
    const todos = papeis.length ? papeis : u.papel ? [u.papel] : [];
    if (!todos.length) throw new UnprocessableEntityException('Usuário sem papel.');

    const delegacao: Delegacao = {
      usuarioId: u.id,
      logtoId: u.logtoId,
      nome: u.nome,
      papel: papelPrincipal(todos) ?? u.papel,
      papeis: todos,
      escopos: scopesForRoles(todos),
      filialId: u.filialId,
      departamentoIds: await this.repo.departamentosDoUsuario(u.id),
      condutorId: u.condutorId,
    };
    const { token, expiraEm } = await this.assinador.assinar(delegacao, agora);
    await this.auditoria.registrar({
      atorId: atorId(solicitante),
      acao: 'agente.token_delegado',
      entidade: 'usuario',
      entidadeId: u.id,
      dados: {
        papel: delegacao.papel,
        filialId: delegacao.filialId,
        departamentoIds: delegacao.departamentoIds,
        expiraEm: expiraEm.toISOString(),
      },
    });
    return {
      token,
      tipo: 'Bearer',
      expiraEm,
      expiraEmSegundos: VALIDADE_DELEGADO_S,
      usuario: {
        id: u.id,
        nome: u.nome,
        papel: delegacao.papel,
        filialId: delegacao.filialId,
        departamentoIds: delegacao.departamentoIds,
      },
    };
  }
}
