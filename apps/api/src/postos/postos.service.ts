import { Injectable, NotFoundException } from '@nestjs/common';
import { exigirPapel } from '../auth/exigir-papel';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { dataIso } from '../comum/consulta';
import { AuditoriaService } from '../core/auditoria.service';
import { PostosRepositorio } from './postos.repositorio';
import {
  precosManuais,
  type CorrigirPosto,
  type FiltrosPostos,
  type FiltrosPrecosRede,
  type PostoResposta,
  type PrecoRedeResposta,
} from './postos.schema';
import { resumirPrecosRede } from './precos-rede';

/** Postos da rede do Prime; a gestão de frota corrige cadastro e preço no Cadastro. */
@Injectable()
export class PostosService {
  constructor(
    private readonly repo: PostosRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosPostos): Promise<PostoResposta[]> {
    return this.repo.listar(filtros);
  }

  /** Tabela "Preços da rede" (#91): menor, média e posto mais barato por cidade e produto. */
  async precosRede(filtros: FiltrosPrecosRede): Promise<PrecoRedeResposta[]> {
    const resumo = resumirPrecosRede(await this.repo.precosVigentes(filtros));
    return resumo.map((r) => ({ ...r, coletadoEm: dataIso(r.coletadoEm)! }));
  }

  async detalhe(id: string): Promise<PostoResposta> {
    const posto = await this.repo.porId(id);
    if (!posto) throw new NotFoundException('Posto não encontrado.');
    return posto;
  }

  /** Cadastro › Postos e preços: o preço manual vira o vigente (é o mais recente). */
  async corrigir(
    id: string,
    { precos, ...campos }: CorrigirPosto,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<PostoResposta> {
    exigirPapel(usuario, 'gestao_frota', 'Só a gestão de frota corrige postos e preços.');
    const antes = await this.detalhe(id);
    const manuais = precosManuais(precos);
    const depois = await this.repo.corrigir(id, campos, manuais, agora);
    if (!depois) throw new NotFoundException('Posto não encontrado.');
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'posto.corrigido',
      entidade: 'posto',
      entidadeId: id,
      dados: { antes, depois, precosManuais: manuais },
    });
    return depois;
  }
}
