import { can } from '@frota/auth';
import { cotaDaPessoa, intervaloDoMes, mesCuiaba } from '@frota/domain';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { CotasRepositorio } from './cotas.repositorio';
import type { CotaResposta } from './cotas.schema';

/** Ler a cota: token de serviço (agente) ou escopo `veiculos:ler`. */
function podeLer(usuario: Autenticado): boolean {
  return (
    usuario.tipo === 'servico' ||
    can({ scopes: usuario.escopos, roles: usuario.papeis }, 'veiculos:ler')
  );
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
    if (!podeLer(usuario)) {
      throw new ForbiddenException('Seu perfil não tem a permissão veiculos:ler.');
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
