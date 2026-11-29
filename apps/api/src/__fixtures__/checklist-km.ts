import {
  ChecklistKmRepositorio,
  type ChecklistDoKm,
  type CorrecaoKm,
} from '../checklists/checklist-km.repositorio';
import { PESSOAS, VEICULOS } from './cenario';

export const FEITO = new Date('2026-11-28T10:00:00Z');
export const CK = '7a000000-0000-4000-8000-000000000001';

export class ChecklistKmRepositorioFalso extends ChecklistKmRepositorio {
  correcoes: CorrecaoKm[] = [];
  anterior = 18_240;
  linha: ChecklistDoKm = {
    id: CK,
    veiculoId: VEICULOS.polo,
    condutorId: PESSOAS.thiago,
    km: 18_300,
    realizadoEm: FEITO,
    criadoEm: FEITO,
  };
  async checklist(id: string) {
    return id === this.linha.id ? this.linha : null;
  }
  async kmAnterior() {
    return this.anterior;
  }
  async corrigir(c: CorrecaoKm) {
    this.correcoes.push(c);
  }
}
