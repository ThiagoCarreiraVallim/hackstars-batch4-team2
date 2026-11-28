import { ConsultasAgenteRepositorio } from '../consultas-agente/consultas-agente.repositorio';
import type {
  AbastecimentoResposta,
  FiltrosAbastecimentosVeiculo,
  FiltrosMultas,
  FiltrosRevisoesVeiculo,
  MultaResposta,
  RevisaoResposta,
} from '../consultas-agente/consultas-agente.schema';
import { PESSOAS, VEICULOS } from './cenario';

export const ABASTECIMENTO_RECUSADO: AbastecimentoResposta = {
  id: 'ab000000-0000-4000-8000-000000000001',
  veiculoId: VEICULOS.polo,
  condutorId: PESSOAS.thiago,
  data: new Date('2026-11-28T12:12:00Z'),
  posto: 'Posto Trevo',
  cidade: 'Sinop',
  litros: 60,
  valor: 0,
  km: 18_240,
  combustivel: 'gasolina',
  status: 'recusado',
  motivoRecusa: 'Litros acima da capacidade do tanque',
  codigoBloqueio: 'capacidade_tanque',
  mensagemPrime: 'TRANSACAO NEGADA',
  cartaoFinal: '5093',
  origem: 'prime',
};

export class ConsultasAgenteRepositorioFalso extends ConsultasAgenteRepositorio {
  async abastecimentos(veiculoId: string, f: FiltrosAbastecimentosVeiculo) {
    return [ABASTECIMENTO_RECUSADO].filter(
      (a) => a.veiculoId === veiculoId && (!f.status || a.status === f.status),
    );
  }

  async revisoes(veiculoId: string, f: FiltrosRevisoesVeiculo): Promise<RevisaoResposta[]> {
    const todas: RevisaoResposta[] = [
      {
        id: 'ae000000-0000-4000-8000-000000000001',
        veiculoId: VEICULOS.polo,
        descricao: 'Revisão 20.000 km',
        kmPrevisto: 20_000,
        dataPrevista: '2026-12-15',
        realizada: false,
      },
    ];
    return todas.filter((r) => r.veiculoId === veiculoId && (!f.pendentes || !r.realizada));
  }

  async multas(f: FiltrosMultas): Promise<MultaResposta[]> {
    const todas: MultaResposta[] = [
      {
        id: 'af000000-0000-4000-8000-000000000001',
        veiculoId: VEICULOS.hilux,
        condutorId: PESSOAS.joao,
        dataInfracao: new Date('2026-11-05T14:00:00Z'),
        codigoInfracao: '74550',
        ait: null,
        local: 'BR-163',
        descricao: 'Velocidade acima da máxima em até 20%',
        valor: 130.16,
        prazoRecurso: '2026-12-20',
        prazoIndicacao: null,
        status: 'recebida',
      },
    ];
    return todas.filter(
      (m) =>
        (!f.veiculoId || m.veiculoId === f.veiculoId) &&
        (!f.condutorId || m.condutorId === f.condutorId),
    );
  }
}
