import { randomUUID } from 'node:crypto';
import {
  diffModeloChecklist,
  diffVazio,
  resumoDiffModeloChecklist,
  validarModeloChecklist,
} from '@frota/domain';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ACAO_VERSIONADO, ChecklistVersoesRepositorio } from './checklist-versoes.repositorio';
import {
  MSG_CONFLITO,
  type ConfiguracaoModelo,
  type NovaVersao,
  type VersaoModelo,
} from './checklist-versoes.schema';
import { aplicarEdicao, paraConfiguracao, planoNovaVersao } from './versionamento';

export const MSG_SEM_MUDANCA = 'Nada mudou em relação à versão atual.';

/** 400 com todas as mensagens, para a tela listar (`mensagens`). */
function invalido(mensagens: string[]): BadRequestException {
  return new BadRequestException({ statusCode: 400, message: mensagens.join(' '), mensagens });
}

@Injectable()
export class ChecklistVersoesService {
  constructor(private readonly repo: ChecklistVersoesRepositorio) {}

  async configuracao(): Promise<ConfiguracaoModelo> {
    const modelo = await this.repo.vigente();
    if (!modelo) throw new NotFoundException('Não há modelo de checklist ativo.');
    return paraConfiguracao(modelo);
  }

  async versoes(codigo: string): Promise<VersaoModelo[]> {
    const lista = await this.repo.versoes(codigo);
    if (!lista.length) throw new NotFoundException('Modelo de checklist não encontrado.');
    return lista;
  }

  /**
   * Cria a versão `versao_base + 1` com as mudanças, desativa a anterior e audita
   * `checklist_modelo.versionado` com o diff. Checklists já feitos ficam na versão deles.
   */
  async novaVersao(
    id: string,
    corpo: NovaVersao,
    atorId: string,
    agora = new Date(),
    novoId: () => string = randomUUID,
  ): Promise<ConfiguracaoModelo> {
    const modelo = await this.repo.porId(id);
    if (!modelo) throw new NotFoundException('Modelo de checklist não encontrado.');
    if (!modelo.ativo || modelo.versao !== corpo.versaoBase) {
      throw new ConflictException(MSG_CONFLITO);
    }
    const { atual, novo, erros } = aplicarEdicao(modelo, corpo);
    if (erros.length) throw invalido(erros);
    const mensagens = validarModeloChecklist(novo, atual);
    if (mensagens.length) throw invalido(mensagens);
    const diff = diffModeloChecklist(atual, novo);
    if (diffVazio(diff)) throw invalido([MSG_SEM_MUDANCA]);

    const plano = planoNovaVersao(modelo, novo, atorId, agora, novoId);
    const resultado = await this.repo.criarVersao(plano, {
      atorId,
      acao: ACAO_VERSIONADO,
      entidade: 'checklist_modelo',
      entidadeId: plano.modelo.id,
      dados: {
        codigo: modelo.codigo,
        de: { id: modelo.id, versao: modelo.versao },
        para: { id: plano.modelo.id, versao: plano.modelo.versao },
        diff,
        resumo: resumoDiffModeloChecklist(diff),
      },
    });
    if (resultado === 'conflito') throw new ConflictException(MSG_CONFLITO);
    const criado = await this.repo.porId(plano.modelo.id);
    if (!criado) throw new NotFoundException('Modelo de checklist não encontrado.');
    return paraConfiguracao(criado);
  }
}
