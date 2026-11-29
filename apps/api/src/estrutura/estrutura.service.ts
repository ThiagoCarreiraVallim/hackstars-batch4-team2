import { can, restringir } from '@frota/auth';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { restricaoDaSessao } from '../comum/escopo-sql';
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
  FiltrosDepartamentos,
  FiltrosFiliais,
  FiltrosSubunidades,
} from './estrutura.schema';

/** Slug estável do nome: sem acento, minúsculo, `_` entre as palavras (até 44 caracteres). */
export function slugDoNome(nome: string): string {
  return nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 44)
    .replace(/_+$/g, '');
}

const MSG_NOME_DUPLICADO = 'Já existe um departamento com esse nome.';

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

  /** Escopo C4: o gestor de filial só vê a filial dele. */
  async filiais(filtros: FiltrosFiliais, usuario: Autenticado) {
    const restricao = restricaoDaSessao({ empresaId: filtros.empresaId }, usuario);
    if (restricao.vazio) return [];
    return this.repo.filiais(filtros, restricao);
  }

  async filial(id: string) {
    const filial = await this.repo.filialPorId(id);
    if (!filial) throw new NotFoundException('Filial não encontrada.');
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

  async atualizarFilial(id: string, dados: AtualizarFilial, atorId: string, agora = new Date()) {
    const antes = await this.filial(id);
    const depois = await this.repo.atualizarFilial(id, dados, agora);
    if (!depois) throw new NotFoundException('Filial não encontrada.');
    await this.auditoria.registrar({
      atorId,
      acao: 'filial.atualizada',
      entidade: 'filial',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return depois;
  }

  /** Padrão: só ativos. Descontinuados exigem `veiculos:editar`. O gestor vê só os dele. */
  async departamentos(filtros: FiltrosDepartamentos, usuario: Autenticado) {
    const incluirInativos = filtros.incluirInativos ?? false;
    if (incluirInativos && !this.podeEditar(usuario)) {
      throw new ForbiddenException('Seu perfil não tem a permissão veiculos:editar.');
    }
    const filtro = restringir({}, escopoDaSessao(usuario));
    if (filtro.vazio) return [];
    return this.repo.departamentos({ incluirInativos, ids: filtro.departamentoIds });
  }

  private podeEditar(usuario: Autenticado) {
    return can({ scopes: usuario.escopos, roles: usuario.papeis }, 'veiculos:editar');
  }

  private async departamento(id: string) {
    const d = await this.repo.departamentoPorId(id);
    if (!d) throw new NotFoundException('Departamento não encontrado.');
    return d;
  }

  async criarDepartamento(dados: CriarDepartamento, usuario: Autenticado, agora = new Date()) {
    const base = slugDoNome(dados.nome);
    if (!base) throw new BadRequestException('O nome precisa ter letras ou números.');
    if (await this.repo.departamentoPorNome(dados.nome)) {
      throw new ConflictException(MSG_NOME_DUPLICADO);
    }
    const usados = new Set(await this.repo.codigosDepartamento(base));
    let codigo = base;
    for (let n = 2; usados.has(codigo); n++) codigo = `${base}_${n}`;
    const criado = await this.repo.criarDepartamento({ codigo, nome: dados.nome }, agora);
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'departamento.criado',
      entidade: 'departamento',
      entidadeId: criado.id,
      dados: { codigo: criado.codigo, nome: criado.nome },
    });
    return criado;
  }

  async atualizarDepartamento(
    id: string,
    dados: AtualizarDepartamento,
    usuario: Autenticado,
    agora = new Date(),
  ) {
    const antes = await this.departamento(id);
    const renomear = dados.nome !== undefined && dados.nome !== antes.nome;
    const mudarAtivo = dados.ativo !== undefined && dados.ativo !== antes.ativo;

    if (renomear) {
      const igual = await this.repo.departamentoPorNome(dados.nome!);
      if (igual && igual.id !== id) throw new ConflictException(MSG_NOME_DUPLICADO);
    }
    const emUso = antes.pessoas + antes.veiculos > 0;
    if (mudarAtivo && dados.ativo === false && emUso && dados.confirmar !== true) {
      throw new ConflictException({
        codigo: 'departamento_em_uso',
        pessoas: antes.pessoas,
        veiculos: antes.veiculos,
        message: `O departamento "${antes.nome}" tem ${antes.pessoas} pessoa(s) e ${antes.veiculos} veículo(s).`,
      });
    }
    if (!renomear && !mudarAtivo) return antes;

    const depois = await this.repo.atualizarDepartamento(
      id,
      {
        ...(renomear ? { nome: dados.nome } : {}),
        ...(mudarAtivo ? { ativo: dados.ativo } : {}),
      },
      agora,
    );
    if (!depois) throw new NotFoundException('Departamento não encontrado.');

    const ator = atorId(usuario);
    if (renomear) {
      await this.auditoria.registrar({
        atorId: ator,
        acao: 'departamento.renomeado',
        entidade: 'departamento',
        entidadeId: id,
        dados: { de: antes.nome, para: depois.nome },
      });
    }
    if (mudarAtivo) {
      await this.auditoria.registrar({
        atorId: ator,
        acao: dados.ativo ? 'departamento.reativado' : 'departamento.descontinuado',
        entidade: 'departamento',
        entidadeId: id,
        dados: { nome: depois.nome, pessoas: antes.pessoas, veiculos: antes.veiculos },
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
