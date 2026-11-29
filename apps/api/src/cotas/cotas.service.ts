import { can } from '@frota/auth';
import { cotaDaPessoa, intervaloDoMes, mesCuiaba } from '@frota/domain';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { CotasRepositorio } from './cotas.repositorio';
import type { CotaResposta } from './cotas.schema';

/**
 * Ler a cota: token de serviço (agente), gestão (`checklists:ler` ou `painel:ler`, vê qualquer
 * pessoa) ou a própria pessoa (`condutorId` do login igual ao `pessoaId`).
 */
function podeLer(usuario: Autenticado, pessoaId: string): boolean {
  if (usuario.tipo === 'servico') return true;
  const perfil = { scopes: usuario.escopos, roles: usuario.papeis };
  if (can(perfil, 'checklists:ler') || can(perfil, 'painel:ler')) return true;
  return usuario.condutorId !== null && usuario.condutorId === pessoaId;
}

@Injectable()
export class CotasService {
  constructor(
    private readonly repo: CotasRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  async consultar(
    pessoaId: string,
    mes: string | undefined,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<CotaResposta> {
    if (!podeLer(usuario, pessoaId)) {
      throw new ForbiddenException('Você só pode consultar a sua própria cota de combustível.');
    }
    return this.montar(pessoaId, mes ?? mesCuiaba(agora));
  }

  async definir(
    pessoaId: string,
    cotaLitrosMes: number | null,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<CotaResposta> {
    const antes = await this.repo.cotaDa(pessoaId);
    if (antes === undefined) throw new NotFoundException('Pessoa não encontrada.');
    await this.repo.definirCota(pessoaId, cotaLitrosMes, agora);
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'condutor.cota_alterada',
      entidade: 'condutor',
      entidadeId: pessoaId,
      dados: { antes, depois: cotaLitrosMes },
    });
    return this.montar(pessoaId, mesCuiaba(agora));
  }

  private async montar(pessoaId: string, mes: string): Promise<CotaResposta> {
    const cota = await this.repo.cotaDa(pessoaId);
    if (cota === undefined) throw new NotFoundException('Pessoa não encontrada.');
    const { inicio, fim } = intervaloDoMes(mes);
    const consumo = await this.repo.consumo(pessoaId, inicio, fim);
    const c = cotaDaPessoa({ cotaLitrosMes: cota, consumidoLitros: consumo.litros });
    return {
      pessoaId,
      mes,
      cotaLitrosMes: c.cotaLitros,
      consumidoLitros: c.consumidoLitros,
      restanteLitros: c.restanteLitros,
      percentualUsado: c.percentualUsado,
      situacao: c.situacao,
      abastecimentos: consumo.abastecimentos,
    };
  }
}
