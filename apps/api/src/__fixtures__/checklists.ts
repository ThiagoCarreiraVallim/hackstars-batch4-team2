import { randomUUID } from 'node:crypto';
import {
  ChecklistsRepositorio,
  type EventoLiberacao,
  type FotoNova,
  type ModeloChecklist,
  type NovoChecklist,
  type VeiculoChecklist,
} from '../checklists/checklists.repositorio';
import type {
  ChecklistResposta,
  FiltrosChecklists,
  FotoResposta,
  RevisarChecklist,
} from '../checklists/checklists.schema';
import { MODELO_C1, VEICULOS } from './cenario';

export const MODELO_FALSO: ModeloChecklist = {
  id: MODELO_C1,
  versao: 1,
  fotosExigidas: [
    'frente',
    'lateral_direita',
    'lateral_esquerda',
    'traseira',
    'painel_hodometro',
  ].map((posicao, i) => ({ id: `7f000000-0000-4000-8000-00000000000${i + 1}`, posicao })),
};

export class ChecklistsRepositorioFalso extends ChecklistsRepositorio {
  readonly linhas: ChecklistResposta[] = [];
  readonly chaves = new Map<string, string>();
  readonly eventos: EventoLiberacao[] = [];
  readonly kms: number[] = [];
  readonly veiculos: VeiculoChecklist[] = [
    {
      id: VEICULOS.polo,
      placa: 'RQP3E45',
      kmAtual: 18_240,
      cartaoStatus: 'liberado',
      cartaoMotivo: null,
    },
    {
      id: VEICULOS.strada,
      placa: 'SBR2C34',
      kmAtual: 31_780,
      cartaoStatus: 'bloqueado',
      cartaoMotivo: 'checklist semanal vencido',
    },
    {
      id: VEICULOS.uno,
      placa: 'SBU5F67',
      kmAtual: 88_410,
      cartaoStatus: 'bloqueado',
      cartaoMotivo: 'multa',
    },
  ];

  async veiculo(veiculoId: string) {
    return this.veiculos.find((v) => v.id === veiculoId) ?? null;
  }

  async modelo(modeloId?: string) {
    return !modeloId || modeloId === MODELO_C1 ? MODELO_FALSO : null;
  }

  async porId(id: string) {
    const c = this.linhas.find((x) => x.id === id);
    return c ? structuredClone(c) : null;
  }

  async porIdMensagem(idMensagem: string) {
    return this.linhas.find((c) => c.idMensagem === idMensagem) ?? null;
  }

  async ultimoDoVeiculo(veiculoId: string) {
    return this.linhas.filter((c) => c.veiculoId === veiculoId).at(-1) ?? null;
  }

  async listar(f: FiltrosChecklists) {
    return this.linhas.filter(
      (c) =>
        (!f.revisao || c.revisao === f.revisao) && (!f.veiculoId || c.veiculoId === f.veiculoId),
    );
  }

  private paraFoto(f: FotoNova): FotoResposta {
    const id = randomUUID();
    this.chaves.set(id, f.chave);
    return {
      id,
      posicao: f.posicao,
      sha256: f.sha256,
      mimetype: f.mimetype,
      tamanhoBytes: f.tamanhoBytes,
      capturadaEm: f.capturadaEm,
      validacaoIa: 'pendente',
      revisao: 'pendente',
      url: `/checklists/fotos/${id}/arquivo`,
    };
  }

  async criar(d: NovoChecklist) {
    if (d.kmInformado) this.kms.push(d.km);
    const c: ChecklistResposta = {
      id: d.id,
      veiculoId: d.veiculoId,
      veiculoPlaca: null,
      condutorId: d.condutorId,
      condutorNome: null,
      modeloId: d.modelo?.id ?? null,
      modeloVersao: d.modelo?.versao ?? null,
      realizadoEm: d.realizadoEm,
      km: d.km,
      itens: d.itens,
      itensNok: d.itensNok,
      observacoes: d.observacoes ?? null,
      origem: d.origem,
      idMensagem: d.idMensagem ?? null,
      atendimentoId: d.atendimentoId ?? null,
      revisao: 'pendente',
      revisadoPor: null,
      revisadoEm: null,
      revisaoObservacao: null,
      fotos: d.fotos.map((f) => this.paraFoto(f)),
      danos: [],
    };
    this.linhas.push(c);
    return structuredClone(c);
  }

  async adicionarFoto(checklistId: string, foto: FotoNova) {
    const c = this.linhas.find((x) => x.id === checklistId)!;
    const existente = c.fotos.find((f) => f.sha256 === foto.sha256);
    if (existente) return existente;
    const nova = this.paraFoto(foto);
    c.fotos.push(nova);
    return nova;
  }

  async foto(fotoId: string) {
    const f = this.linhas.flatMap((c) => c.fotos).find((x) => x.id === fotoId);
    return f ? { ...f, chave: this.chaves.get(fotoId)! } : null;
  }

  async revisar(id: string, r: RevisarChecklist, revisadoPor: string, agora: Date) {
    const c = this.linhas.find((x) => x.id === id);
    if (!c) return null;
    Object.assign(c, {
      revisao: r.situacao,
      revisadoPor,
      revisadoEm: agora,
      revisaoObservacao: r.observacao ?? null,
    });
    c.fotos.forEach((f) => (f.revisao = r.situacao));
    c.danos.push(
      ...r.danos.map((d) => ({
        id: randomUUID(),
        posicao: d.posicao ?? null,
        descricao: d.descricao,
        checklistFotoId: d.checklistFotoId ?? null,
        condutorId: c.condutorId,
        revisao: 'aprovado' as const,
        vistoEm: c.realizadoEm,
      })),
    );
    return structuredClone(c);
  }

  async liberarCartao(e: EventoLiberacao) {
    this.eventos.push(e);
    const v = this.veiculos.find((x) => x.id === e.veiculoId);
    if (v && e.sucesso) Object.assign(v, { cartaoStatus: 'liberado', cartaoMotivo: null });
  }
}
