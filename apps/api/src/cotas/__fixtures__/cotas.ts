// Repositório de cotas em memória (dados fictícios) para os testes do módulo.
import { CotasRepositorio, type Consumo } from '../cotas.repositorio';

export const PESSOA_COM_COTA = 'c0000000-0000-4000-8000-000000000001';
export const PESSOA_SEM_COTA = 'c0000000-0000-4000-8000-000000000002';
export const PESSOA_INEXISTENTE = 'c0000000-0000-4000-8000-000000000999';

interface AbastecimentoFalso {
  condutorId: string;
  ocorridoEm: Date;
  litros: number;
  status: 'aprovado' | 'recusado';
}

export class CotasRepositorioFalso extends CotasRepositorio {
  cotas = new Map<string, number | null>([
    [PESSOA_COM_COTA, 120],
    [PESSOA_SEM_COTA, null],
  ]);

  abastecimentos: AbastecimentoFalso[] = [
    // 30/11 23:30 em Cuiabá = 01/12 03:30 UTC: conta em novembro
    {
      condutorId: PESSOA_COM_COTA,
      ocorridoEm: new Date('2026-12-01T03:30:00Z'),
      litros: 40.4,
      status: 'aprovado',
    },
    {
      condutorId: PESSOA_COM_COTA,
      ocorridoEm: new Date('2026-11-10T12:00:00Z'),
      litros: 45,
      status: 'aprovado',
    },
    // recusado não conta
    {
      condutorId: PESSOA_COM_COTA,
      ocorridoEm: new Date('2026-11-11T12:00:00Z'),
      litros: 60,
      status: 'recusado',
    },
    // 01/11 03:59 UTC = 31/10 em Cuiabá: outubro
    {
      condutorId: PESSOA_COM_COTA,
      ocorridoEm: new Date('2026-11-01T03:59:00Z'),
      litros: 30,
      status: 'aprovado',
    },
    // de outra pessoa
    {
      condutorId: PESSOA_SEM_COTA,
      ocorridoEm: new Date('2026-11-10T12:00:00Z'),
      litros: 50,
      status: 'aprovado',
    },
  ];

  async cotaDa(pessoaId: string) {
    return this.cotas.has(pessoaId) ? (this.cotas.get(pessoaId) ?? null) : undefined;
  }

  async consumo(pessoaId: string, inicio: Date, fim: Date): Promise<Consumo> {
    const linhas = this.abastecimentos.filter(
      (a) =>
        a.condutorId === pessoaId &&
        a.status === 'aprovado' &&
        a.ocorridoEm >= inicio &&
        a.ocorridoEm < fim,
    );
    return {
      litros: linhas.reduce((s, a) => s + a.litros, 0),
      abastecimentos: linhas.length,
    };
  }

  async definirCota(pessoaId: string, litros: number | null) {
    this.cotas.set(pessoaId, litros);
  }
}
