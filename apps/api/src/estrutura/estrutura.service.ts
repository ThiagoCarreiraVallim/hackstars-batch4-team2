import { can, dentroDoEscopo, restringir } from '@frota/auth';
import { codigoLivreDepartamento, slugDepartamento } from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { Escopo } from '../auth/escopo';
import { exigirPapel } from '../auth/exigir-papel';
import { atorId as atorDe, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { diferencas } from '../veiculos/veiculos.service';
import { EstruturaRepositorio } from './estrutura.repositorio';
import type {
  AtualizarDepartamento,
  AtualizarFilial,
  AtualizarSubunidade,
  CriarDepartamento,
  CriarFilial,
  CriarSubunidade,
  DepartamentoResposta,
  FiltrosDepartamentos,
  FiltrosFiliais,
  FiltrosSubunidades,
} from './estrutura.schema';

export const MSG_DEPARTAMENTO_DUPLICADO = 'Já existe um departamento com esse nome.';

@Injectable()
export class EstruturaService {
  constructor(
    private readonly repo: EstruturaRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  empresas() {
    return this.repo.empresas();
  }

  async empresa(id: string) {
    const empresa = await this.repo.empresaPorId(id);
    if (!empresa) throw new NotFoundException('Empresa não encontrada.');
    return empresa;
  }

  /** `escopo` = área da sessão (C4): o gestor de filial vê só a dele. */
  async filiais(filtros: FiltrosFiliais, escopo: Escopo = {}) {
    const area = restringir({ empresaId: filtros.empresaId }, escopo);
    if (area.vazio) return [];
    return this.repo.filiais(filtros, area);
  }

  async filial(id: string, escopo: Escopo = {}) {
    const filial = await this.repo.filialPorId(id);
    if (!filial || !dentroDoEscopo({ empresaId: filial.empresaId, filialId: id }, escopo)) {
      throw new NotFoundException('Filial não encontrada.');
    }
    return filial;
  }

  async criarFilial(dados: CriarFilial, atorId: string, agora = new Date()) {
    const filial = await this.repo.criarFilial(dados, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'filial.criada',
      entidade: 'filial',
      entidadeId: filial.id,
      dados: { depois: filial },
    });
    return filial;
  }

  /** Correção no Cadastro (aba Filiais): só gestão de frota, com antes e depois na auditoria. */
  async atualizarFilial(
    id: string,
    dados: AtualizarFilial,
    usuario: Autenticado,
    agora = new Date(),
  ) {
    exigirPapel(usuario, 'gestao_frota', 'Só a gestão de frota corrige filiais.');
    const antes = await this.filial(id);
    if (dados.empresaId) await this.empresa(dados.empresaId);
    const depois = await this.repo.atualizarFilial(id, dados, agora);
    if (!depois) throw new NotFoundException('Filial não encontrada.');
    await this.auditoria.registrar({
      atorId: atorDe(usuario),
      acao: 'filial.corrigida',
      entidade: 'filial',
      entidadeId: id,
      dados: { antes, depois, mudancas: diferencas(antes, depois) },
    });
    return depois;
  }

  /**
   * Departamentos (padrão: só ativos). Gestor de filial com setores vê só os dele;
   * `incluirInativos` exige `veiculos:editar`.
   */
  departamentos(
    filtros: FiltrosDepartamentos = { incluirInativos: false },
    usuario?: Autenticado,
    escopo: Escopo = {},
  ) {
    if (filtros.incluirInativos && !(usuario && podeEditarCadastros(usuario))) {
      throw new ForbiddenException('Ver departamentos descontinuados exige veiculos:editar.');
    }
    return this.repo.departamentos({
      incluirInativos: filtros.incluirInativos,
      ids: escopo.departamentoIds,
    });
  }

  async departamento(id: string): Promise<DepartamentoResposta> {
    const depto = await this.repo.departamentoPorId(id);
    if (!depto) throw new NotFoundException('Departamento não encontrado.');
    return depto;
  }

  async criarDepartamento(dados: CriarDepartamento, atorId: string, agora = new Date()) {
    if (await this.repo.departamentoPorNome(dados.nome)) {
      throw new ConflictException(MSG_DEPARTAMENTO_DUPLICADO);
    }
    const codigo = codigoLivreDepartamento(
      slugDepartamento(dados.nome),
      await this.repo.codigosDepartamento(),
    );
    const depto = await this.repo.criarDepartamento({ codigo, nome: dados.nome }, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'departamento.criado',
      entidade: 'departamento',
      entidadeId: depto.id,
      dados: { codigo, nome: depto.nome },
    });
    return depto;
  }

  /**
   * Renomeia (o código não muda), descontinua ou reativa. Descontinuar em uso pede
   * `confirmar: true`; o departamento continua nos registros antigos e no escopo dos gestores.
   */
  async atualizarDepartamento(
    id: string,
    { nome, ativo, confirmar }: AtualizarDepartamento,
    atorId: string,
    agora = new Date(),
  ) {
    const antes = await this.departamento(id);
    const renomear = nome !== undefined && nome !== antes.nome;
    if (renomear) {
      const igual = await this.repo.departamentoPorNome(nome);
      if (igual && igual.id !== id) throw new ConflictException(MSG_DEPARTAMENTO_DUPLICADO);
    }
    const mudarAtivo = ativo !== undefined && ativo !== antes.ativo;
    if (mudarAtivo && !ativo && antes.pessoas + antes.veiculos > 0 && !confirmar) {
      throw new ConflictException({
        statusCode: 409,
        codigo: 'departamento_em_uso',
        pessoas: antes.pessoas,
        veiculos: antes.veiculos,
        message:
          `O departamento "${antes.nome}" tem ${antes.pessoas} pessoa(s) e ` +
          `${antes.veiculos} veículo(s). Confirme para descontinuar.`,
      });
    }
    if (!renomear && !mudarAtivo) return antes;
    const depois = await this.repo.atualizarDepartamento(
      id,
      { ...(renomear && { nome }), ...(mudarAtivo && { ativo }) },
      agora,
    );
    if (!depois) throw new NotFoundException('Departamento não encontrado.');
    const base = { atorId, entidade: 'departamento', entidadeId: id } as const;
    if (renomear) {
      await this.auditoria.registrar({
        ...base,
        acao: 'departamento.renomeado',
        dados: { de: antes.nome, para: depois.nome },
      });
    }
    if (mudarAtivo) {
      await this.auditoria.registrar({
        ...base,
        acao: ativo ? 'departamento.reativado' : 'departamento.descontinuado',
        dados: { pessoas: antes.pessoas, veiculos: antes.veiculos },
      });
    }
    return depois;
  }

  subunidades(filtros: FiltrosSubunidades) {
    return this.repo.subunidades(filtros);
  }

  async subunidade(id: string) {
    const sub = await this.repo.subunidadePorId(id);
    if (!sub) throw new NotFoundException('Subunidade não encontrada.');
    return sub;
  }

  async criarSubunidade(dados: CriarSubunidade, atorId: string, agora = new Date()) {
    if (dados.paiId) await this.subunidade(dados.paiId);
    const sub = await this.repo.criarSubunidade(dados, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'subunidade.criada',
      entidade: 'subunidade',
      entidadeId: sub.id,
      dados: { depois: sub },
    });
    return sub;
  }

  async atualizarSubunidade(
    id: string,
    dados: AtualizarSubunidade,
    atorId: string,
    agora = new Date(),
  ) {
    if (dados.paiId === id)
      throw new BadRequestException('A subunidade não pode ser pai dela mesma.');
    const antes = await this.subunidade(id);
    if (dados.paiId) await this.subunidade(dados.paiId);
    const depois = await this.repo.atualizarSubunidade(id, dados, agora);
    if (!depois) throw new NotFoundException('Subunidade não encontrada.');
    await this.auditoria.registrar({
      atorId,
      acao: 'subunidade.atualizada',
      entidade: 'subunidade',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return depois;
  }
}

export function podeEditarCadastros(usuario: Autenticado): boolean {
  return can({ scopes: usuario.escopos, roles: usuario.papeis }, 'veiculos:editar');
}
