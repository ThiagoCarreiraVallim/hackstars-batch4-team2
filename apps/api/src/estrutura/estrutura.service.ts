import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { exigirPapel } from '../auth/exigir-papel';
import { atorId as atorDe, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { diferencas } from '../veiculos/veiculos.service';
import { EstruturaRepositorio } from './estrutura.repositorio';
import type {
  AtualizarFilial,
  AtualizarSubunidade,
  CriarFilial,
  CriarSubunidade,
  FiltrosFiliais,
  FiltrosSubunidades,
} from './estrutura.schema';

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

  filiais(filtros: FiltrosFiliais) {
    return this.repo.filiais(filtros);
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

  departamentos() {
    return this.repo.departamentos();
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
