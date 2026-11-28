import type {
  Abastecimento,
  FiltroAbastecimentos,
  PrimeClient,
  StatusBloqueio,
} from './prime.schema';

/** Prime em memória para testes, demos e desenvolvimento sem a API real. */
export class InMemoryPrimeClient implements PrimeClient {
  private readonly bloqueios = new Map<string, StatusBloqueio>();

  constructor(
    private readonly abastecimentos: Abastecimento[] = [],
    private readonly agora: () => Date = () => new Date(),
  ) {}

  async listarAbastecimentos({
    desde,
    ate,
    placa,
  }: FiltroAbastecimentos): Promise<Abastecimento[]> {
    return this.abastecimentos.filter(
      (a) => a.dataHora >= desde && a.dataHora <= ate && (!placa || a.placa === placa),
    );
  }

  async consultarBloqueio(placa: string): Promise<StatusBloqueio> {
    return (
      this.bloqueios.get(placa) ?? {
        placa,
        bloqueado: false,
        motivo: null,
        atualizadoEm: this.agora(),
      }
    );
  }

  async bloquearAbastecimento(placa: string, motivo: string): Promise<StatusBloqueio> {
    const status = { placa, bloqueado: true, motivo, atualizadoEm: this.agora() };
    this.bloqueios.set(placa, status);
    return status;
  }

  async liberarAbastecimento(placa: string): Promise<StatusBloqueio> {
    const status = { placa, bloqueado: false, motivo: null, atualizadoEm: this.agora() };
    this.bloqueios.set(placa, status);
    return status;
  }
}
