// Repositório da validação em memória (testes de service, worker e HTTP). Dados SIMULADOS.
import type { ValidacaoIaDetalhe } from '@frota/db';
import {
  MAXIMO_TENTATIVAS,
  ValidacaoFotosRepositorio,
  type ChecklistValidacao,
  type ContextoFoto,
  type FotoReservada,
  type ResultadoValidacao,
} from '../validacao-fotos.repositorio';

export interface FotoFalsa {
  id: string;
  checklistId: string;
  posicao: string;
  chave: string;
  sha256: string;
  mimetype: string;
  tamanhoBytes: number | null;
  simulado: boolean;
  criadoEm: Date;
  validacaoIa: 'pendente' | 'aprovada' | 'alerta' | 'recusada';
  motivo: string | null;
  detalhe: ValidacaoIaDetalhe | null;
  validadoEm: Date | null;
  tentativas: number;
  proximaEm: Date | null;
  processandoDesde: Date | null;
}

export interface ChecklistFalso {
  id: string;
  veiculoId: string;
  condutorId: string;
  placa: string | null;
  km: number | null;
  realizadoEm: Date;
}

export class ValidacaoFotosRepositorioFalso extends ValidacaoFotosRepositorio {
  readonly checklists: ChecklistFalso[] = [];
  readonly fotos: FotoFalsa[] = [];
  readonly telefones = new Map<string, string>();
  readonly auditoria: { acao: string; dados: unknown }[] = [];
  private seq = 0;

  addChecklist(c: Partial<ChecklistFalso> & { id: string }): ChecklistFalso {
    const novo: ChecklistFalso = {
      veiculoId: 'c1000000-0000-4000-8000-000000000001',
      condutorId: 'c0000000-0000-4000-8000-000000000001',
      placa: 'ABC1D23',
      km: 10_000,
      realizadoEm: new Date('2026-11-02T12:00:00Z'),
      ...c,
    };
    this.checklists.push(novo);
    return novo;
  }

  addFoto(checklistId: string, posicao: string, f: Partial<FotoFalsa> = {}): FotoFalsa {
    this.seq++;
    const nova: FotoFalsa = {
      id: `f0000000-0000-4000-8000-${String(this.seq).padStart(12, '0')}`,
      checklistId,
      posicao,
      chave: `checklists/${checklistId}/${this.seq}.jpg`,
      sha256: String(this.seq).padStart(64, '0'),
      mimetype: 'image/jpeg',
      tamanhoBytes: 100,
      simulado: false,
      criadoEm: new Date(Date.UTC(2026, 10, 2, 12, 0, this.seq)),
      validacaoIa: 'pendente',
      motivo: null,
      detalhe: null,
      validadoEm: null,
      tentativas: 0,
      proximaEm: null,
      processandoDesde: null,
      ...f,
    };
    this.fotos.push(nova);
    return nova;
  }

  foto(id: string) {
    return this.fotos.find((f) => f.id === id)!;
  }

  async reservar(agora: Date, limite: number): Promise<FotoReservada[]> {
    const vence = agora.getTime() - 5 * 60_000;
    const fila = this.fotos
      .filter(
        (f) =>
          f.validacaoIa === 'pendente' &&
          !f.simulado &&
          f.motivo == null &&
          f.tentativas < MAXIMO_TENTATIVAS &&
          (!f.proximaEm || f.proximaEm <= agora) &&
          (!f.processandoDesde || f.processandoDesde.getTime() < vence),
      )
      .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime())
      .slice(0, limite);
    return fila.map((f) => {
      f.processandoDesde = agora;
      f.tentativas++;
      return {
        id: f.id,
        checklistId: f.checklistId,
        posicao: f.posicao,
        chave: f.chave,
        sha256: f.sha256,
        mimetype: f.mimetype,
        tamanhoBytes: f.tamanhoBytes,
        tentativas: f.tentativas,
      };
    });
  }

  async contexto(foto: FotoReservada): Promise<ContextoFoto | null> {
    const c = this.checklists.find((x) => x.id === foto.checklistId);
    if (!c) return null;
    const anterior = this.checklists
      .filter((x) => x.veiculoId === c.veiculoId && x.id !== c.id && x.realizadoEm < c.realizadoEm)
      .sort((a, b) => b.realizadoEm.getTime() - a.realizadoEm.getTime())[0];
    const ids = anterior ? [c.id, anterior.id] : [c.id];
    return {
      checklistId: c.id,
      veiculoId: c.veiculoId,
      condutorId: c.condutorId,
      placa: c.placa,
      km: c.km,
      kmAnterior: anterior?.km ?? null,
      repetida: this.fotos.some(
        (f) => f.sha256 === foto.sha256 && f.id !== foto.id && ids.includes(f.checklistId),
      ),
    };
  }

  async gravarResultado(foto: FotoReservada, r: ResultadoValidacao, agora: Date) {
    Object.assign(this.foto(foto.id), {
      validacaoIa: r.situacao,
      motivo: r.motivo,
      detalhe: r.detalhe,
      validadoEm: agora,
      processandoDesde: null,
      proximaEm: null,
    });
    this.auditoria.push({
      acao: 'checklist.foto_validada_ia',
      dados: {
        fotoId: foto.id,
        checklistId: foto.checklistId,
        situacao: r.situacao,
        codigos: r.detalhe.motivos.map((m) => m.codigo),
      },
    });
  }

  async adiar(fotoId: string, proximaEm: Date) {
    Object.assign(this.foto(fotoId), { proximaEm, processandoDesde: null });
  }

  async desistir(foto: FotoReservada, codigo: string, agora: Date) {
    Object.assign(this.foto(foto.id), {
      motivo: codigo,
      processandoDesde: null,
      proximaEm: null,
      validadoEm: agora,
    });
    this.auditoria.push({
      acao: 'checklist.foto_sem_validacao_ia',
      dados: { fotoId: foto.id, codigo },
    });
  }

  async checklist(id: string): Promise<ChecklistValidacao | null> {
    const c = this.checklists.find((x) => x.id === id);
    if (!c) return null;
    return {
      id: c.id,
      veiculoId: c.veiculoId,
      condutorId: c.condutorId,
      placa: c.placa,
      fotos: this.fotos
        .filter((f) => f.checklistId === id)
        .sort((a, b) => a.criadoEm.getTime() - b.criadoEm.getTime())
        .map((f) => ({
          id: f.id,
          posicao: f.posicao,
          validacaoIa: f.validacaoIa,
          motivo: f.motivo,
          detalhe: f.detalhe,
          validadoEm: f.validadoEm,
          tentativas: f.tentativas,
        })),
    };
  }

  async telefonePrincipal(condutorId: string) {
    return this.telefones.get(condutorId) ?? null;
  }
}
