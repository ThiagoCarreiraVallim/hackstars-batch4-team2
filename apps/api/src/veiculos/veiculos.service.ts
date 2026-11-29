import { normalizarPlaca, placaValida } from '@frota/domain';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Autenticado } from '../auth/usuario-atual';
import { podeVerDadosPessoais } from '../comum/dados-pessoais';
import { restricaoDaSessao } from '../comum/escopo-sql';
import { AuditoriaService } from '../core/auditoria.service';
import { VeiculosRepositorio } from './veiculos.repositorio';
import type {
  AtualizarVeiculo,
  CriarVeiculo,
  FiltrosVeiculos,
  VeiculoResposta,
} from './veiculos.schema';

/**
 * LGPD: o `cod_veiculo` do Prime liga o veículo pseudonimizado ao cadastro real no Prime (de
 * lá se chega à placa). Sai só para quem tem o escopo `dados_pessoais:ler`; o resto recebe
 * `prime.codigo = null`.
 */
export function paraUsuario(v: VeiculoResposta, usuario: Autenticado): VeiculoResposta {
  if (!v.prime || v.prime.codigo === null || podeVerDadosPessoais(usuario)) return v;
  return { ...v, prime: { ...v.prime, codigo: null } };
}

/** Regras de aplicação de veículos. Regra de negócio pura vai para @frota/domain. */
@Injectable()
export class VeiculosService {
  constructor(
    private readonly repo: VeiculosRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  /** Escopo C4: gestor de filial vê só a filial e os setores dele (e veículo sem setor). */
  async listar(filtros: FiltrosVeiculos, usuario: Autenticado): Promise<VeiculoResposta[]> {
    const restricao = restricaoDaSessao(filtros, usuario);
    if (restricao.vazio) return [];
    return (await this.repo.listar(filtros, restricao)).map((v) => paraUsuario(v, usuario));
  }

  /** Fora do escopo responde 404, como se o veículo não existisse. */
  async detalhe(id: string, usuario: Autenticado): Promise<VeiculoResposta> {
    const restricao = restricaoDaSessao({}, usuario);
    const veiculo = restricao.vazio ? null : await this.repo.porId(id, restricao);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    return paraUsuario(veiculo, usuario);
  }

  private async buscar(id: string): Promise<VeiculoResposta> {
    const veiculo = await this.repo.porId(id);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    return veiculo;
  }

  async porPlaca(placa: string, usuario: Autenticado): Promise<VeiculoResposta> {
    if (!placaValida(placa)) throw new BadRequestException('Placa inválida.');
    const restricao = restricaoDaSessao({}, usuario);
    const veiculo = restricao.vazio
      ? null
      : await this.repo.porPlaca(normalizarPlaca(placa), restricao);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    return paraUsuario(veiculo, usuario);
  }

  async criar(dados: CriarVeiculo, atorId: string, agora = new Date()): Promise<VeiculoResposta> {
    const veiculo = await this.repo.criar(dados, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'veiculo.criado',
      entidade: 'veiculo',
      entidadeId: veiculo.id,
      dados: { depois: veiculo },
    });
    return veiculo;
  }

  async atualizar(
    id: string,
    dados: AtualizarVeiculo,
    atorId: string,
    agora = new Date(),
  ): Promise<VeiculoResposta> {
    const antes = await this.buscar(id);
    const depois = await this.repo.atualizar(id, dados, agora);
    if (!depois) throw new NotFoundException('Veículo não encontrado.');
    await this.auditoria.registrar({
      atorId,
      acao: 'veiculo.atualizado',
      entidade: 'veiculo',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return depois;
  }
}

/** Só os campos que mudaram: { campo: { antes, depois } }. */
export function diferencas<T extends object>(antes: T, depois: T) {
  const saida: Record<string, { antes: unknown; depois: unknown }> = {};
  for (const chave of Object.keys(depois) as (keyof T)[]) {
    if (chave === 'atualizadoEm') continue;
    if (JSON.stringify(antes[chave]) !== JSON.stringify(depois[chave])) {
      saida[chave as string] = { antes: antes[chave], depois: depois[chave] };
    }
  }
  return saida;
}
