// Repositório da pré-validação em memória (testes de service e HTTP). Dados SIMULADOS.
import { PreValidacaoRepositorio, type ContextoPreValidacao } from '../pre-validacao.repositorio';

export class PreValidacaoRepositorioFalso extends PreValidacaoRepositorio {
  readonly fotosExigidas = new Map<string, string>();
  readonly veiculos = new Map<string, ContextoPreValidacao & { shas?: string[] }>();

  async posicaoDaFotoExigida(id: string) {
    return this.fotosExigidas.get(id) ?? null;
  }

  async contextoVeiculo(veiculoId: string, sha256: string) {
    const v = this.veiculos.get(veiculoId);
    if (!v) return null;
    return {
      placa: v.placa,
      kmAnterior: v.kmAnterior,
      repetida: v.repetida || Boolean(v.shas?.includes(sha256)),
    };
  }
}
