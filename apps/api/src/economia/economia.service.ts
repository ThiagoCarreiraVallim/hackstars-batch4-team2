import { can } from '@frota/auth';
import {
  calcularEconomiaCombustivel,
  intervaloDoMes,
  mesCuiaba,
  ultimoMesFechado,
} from '@frota/domain';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { escopoDaSessao } from '../auth/escopo';
import type { Autenticado } from '../auth/usuario-atual';
import { EconomiaRepositorio } from './economia.repositorio';
import type { EconomiaResposta, FiltrosEconomia } from './economia.schema';

/** `painel:ler` ou token de serviço (agente/MCP). */
export function podeVerEconomia(usuario: Autenticado): boolean {
  if (usuario.tipo === 'servico') return true;
  return can({ scopes: usuario.escopos, roles: usuario.papeis }, 'painel:ler');
}

@Injectable()
export class EconomiaService {
  constructor(private readonly repo: EconomiaRepositorio) {}

  async economia(
    f: FiltrosEconomia,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<EconomiaResposta> {
    if (!podeVerEconomia(usuario)) {
      throw new ForbiddenException('Seu perfil não tem a permissão painel:ler.');
    }
    const filial = f.filialId ?? f.unidade;
    const departamento = f.departamento ?? f.setor;
    const [grupos, precos] = await Promise.all([
      this.repo.grupos(
        {
          inicio: intervaloDoMes(f.de).inicio,
          fim: intervaloDoMes(f.ate).fim,
          empresaIds: f.empresa,
          filialIds: filial ? [filial] : undefined,
          departamentoIds: departamento ? [departamento] : undefined,
        },
        escopoDaSessao(usuario),
      ),
      this.repo.precosRede(),
    ]);
    const mesCidade = ultimoMesFechado(f.de, f.ate, mesCuiaba(agora));
    return {
      de: f.de,
      ate: f.ate,
      mesCidade,
      ...calcularEconomiaCombustivel(grupos, precos, mesCidade),
    };
  }
}
