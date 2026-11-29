import { dentroDoEscopo, restringir } from '@frota/auth';
import { diaEmMt, situacaoVencimento } from '@frota/domain';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { Escopo } from '../auth/escopo';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { dataIso } from '../comum/consulta';
import { revelarDadosPessoais } from '../comum/dados-pessoais';
import { mascararDadosPessoais } from '../comum/lgpd';
import { AuditoriaService } from '../core/auditoria.service';
import { CondutoresRepositorio } from './condutores.repositorio';
import type {
  CondutorLinha,
  CondutorResposta,
  ConsultaDetalheCondutor,
  FiltrosCondutores,
} from './condutores.schema';

@Injectable()
export class CondutoresService {
  constructor(
    private readonly repo: CondutoresRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  async listar(
    filtros: FiltrosCondutores,
    usuario: Autenticado,
    escopo: Escopo = {},
    agora = new Date(),
  ): Promise<CondutorResposta[]> {
    const area = restringir(filtros, escopo);
    if (area.vazio) return [];
    const linhas = await this.repo.listar(filtros, new Date(diaEmMt(agora)), area);
    return this.responder(linhas, filtros, usuario, agora);
  }

  async detalhe(
    id: string,
    consulta: ConsultaDetalheCondutor,
    usuario: Autenticado,
    escopo: Escopo = {},
    agora = new Date(),
  ): Promise<CondutorResposta> {
    const linha = await this.repo.porId(id);
    // fora da área da sessão (C4) = 404, sem revelar que existe
    if (!linha || !dentroDoEscopo(linha, escopo)) {
      throw new NotFoundException('Condutor não encontrado.');
    }
    const [resposta] = await this.responder([linha], consulta, usuario, agora);
    return resposta!;
  }

  /** Alerta de CNH + LGPD: mascara, salvo pedido de quem tem o escopo (fica auditado). */
  private async responder(
    linhas: CondutorLinha[],
    { revelar, diasAlerta }: { revelar: boolean; diasAlerta: number },
    usuario: Autenticado,
    agora: Date,
  ): Promise<CondutorResposta[]> {
    const semMascara = revelarDadosPessoais(usuario, revelar);
    if (semMascara && linhas.length > 0) {
      await this.auditoria.registrar({
        atorId: atorId(usuario),
        acao: 'condutor.dados_pessoais_lidos',
        entidade: 'condutor',
        entidadeId: linhas.length === 1 ? linhas[0]!.id : null,
        dados: { condutores: linhas.map((l) => l.id) },
      });
    }
    return linhas.map((l) => {
      const resposta: CondutorResposta = {
        ...l,
        cnhValidade: dataIso(l.cnhValidade),
        alertaCnh: situacaoVencimento(l.cnhValidade, agora, diasAlerta),
      };
      return semMascara ? resposta : mascararDadosPessoais(resposta);
    });
  }
}
