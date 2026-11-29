// Visões salvas (F11): só gestão de frota e diretoria, cada pessoa com as próprias visões.
// Auditoria `visao_salva.criada|atualizada|apagada` só com id e nome (a config não é dado
// pessoal, mas não precisa ir ao log).
import { MAX_VISOES_SALVAS } from '@frota/domain';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { erroPostgres } from '../comum/pg-erros.filter';
import { AuditoriaService } from '../core/auditoria.service';
import { VisoesSalvasRepositorio } from './visoes-salvas.repositorio';
import {
  PAPEIS_VISAO,
  type AtualizarVisao,
  type CriarVisao,
  type VisaoSalva,
} from './visoes-salvas.schema';

export const MSG_SEM_PERFIL = 'Seu perfil não usa a visão personalizada.';
export const MSG_NOME_REPETIDO = 'Já existe uma visão com esse nome.';
export const MSG_LIMITE = `Você já tem ${MAX_VISOES_SALVAS} visões salvas. Apague alguma para salvar outra.`;
const MSG_NAO_ACHOU = 'Visão não encontrada.';

/** id em `usuarios` de quem pode usar a visão; senão 403 (inclui o token de serviço). */
export function donoDaVisao(usuario: Autenticado): string {
  const temPapel = usuario.papeis.some((p) => (PAPEIS_VISAO as readonly string[]).includes(p));
  if (usuario.tipo !== 'pessoa' || !usuario.usuarioId || !temPapel) {
    throw new ForbiddenException(MSG_SEM_PERFIL);
  }
  return usuario.usuarioId;
}

function nomeDuplicado(erro: unknown): boolean {
  return erroPostgres(erro)?.code === '23505';
}

@Injectable()
export class VisoesSalvasService {
  constructor(
    private readonly repo: VisoesSalvasRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(usuario: Autenticado): Promise<VisaoSalva[]> {
    return this.repo.listar(donoDaVisao(usuario));
  }

  async criar(dados: CriarVisao, usuario: Autenticado): Promise<VisaoSalva> {
    const dono = donoDaVisao(usuario);
    if (await this.repo.nomeEmUso(dono, dados.nome)) throw new ConflictException(MSG_NOME_REPETIDO);
    if ((await this.repo.contar(dono)) >= MAX_VISOES_SALVAS) {
      throw new UnprocessableEntityException(MSG_LIMITE);
    }
    let visao: VisaoSalva;
    try {
      visao = await this.repo.criar(dono, dados.nome, dados.config);
    } catch (erro) {
      if (nomeDuplicado(erro)) throw new ConflictException(MSG_NOME_REPETIDO);
      throw erro;
    }
    await this.registrar('visao_salva.criada', visao, usuario);
    return visao;
  }

  async atualizar(id: string, dados: AtualizarVisao, usuario: Autenticado): Promise<VisaoSalva> {
    const dono = donoDaVisao(usuario);
    if (!(await this.repo.porId(dono, id))) throw new NotFoundException(MSG_NAO_ACHOU);
    if (dados.nome !== undefined && (await this.repo.nomeEmUso(dono, dados.nome, id))) {
      throw new ConflictException(MSG_NOME_REPETIDO);
    }
    let visao: VisaoSalva | null;
    try {
      visao = await this.repo.atualizar(dono, id, dados);
    } catch (erro) {
      if (nomeDuplicado(erro)) throw new ConflictException(MSG_NOME_REPETIDO);
      throw erro;
    }
    if (!visao) throw new NotFoundException(MSG_NAO_ACHOU);
    await this.registrar('visao_salva.atualizada', visao, usuario);
    return visao;
  }

  async apagar(id: string, usuario: Autenticado): Promise<void> {
    const dono = donoDaVisao(usuario);
    const visao = await this.repo.porId(dono, id);
    if (!visao || !(await this.repo.apagar(dono, id))) throw new NotFoundException(MSG_NAO_ACHOU);
    await this.registrar('visao_salva.apagada', visao, usuario);
  }

  private registrar(acao: string, visao: VisaoSalva, usuario: Autenticado) {
    return this.auditoria.registrar({
      atorId: atorId(usuario),
      acao,
      entidade: 'visao_salva',
      entidadeId: visao.id,
      dados: { id: visao.id, nome: visao.nome },
    });
  }
}
