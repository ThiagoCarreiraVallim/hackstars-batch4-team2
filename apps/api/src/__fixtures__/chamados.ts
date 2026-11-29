import { randomUUID } from 'node:crypto';
import { dentroDaRestricao } from '@frota/auth';
import {
  CATEGORIAS_CHAMADO_C5,
  atrasado,
  diaCodigoOs,
  etapaDoChamado,
  protocoloDoChamado,
} from '@frota/domain';
import {
  ChamadosRepositorio,
  STATUS_DA_ETAPA,
  type ArquivoEvidencia,
  type ContatoAutor,
  type EventoHistorico,
  type MudancaChamado,
  type NovoChamado,
  type VisaoChamados,
} from '../chamados/chamados.repositorio';
import type {
  CategoriaResposta,
  ChamadoResposta,
  FiltrosChamados,
} from '../chamados/chamados.schema';

/** Categorias do C5 com ids fixos (1..11). */
export const CATEGORIAS_FALSAS: CategoriaResposta[] = CATEGORIAS_CHAMADO_C5.map((c, i) => ({
  ...c,
  id: `ca000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
}));

/** Erro igual ao do driver do Postgres para UNIQUE do protocolo. */
export const erroProtocoloDuplicado = () =>
  Object.assign(new Error('duplicate key'), {
    code: '23505',
    constraint_name: 'chamados_protocolo_unique',
  });

interface Interno {
  chamado: ChamadoResposta;
  chaves: Map<string, ArquivoEvidencia>;
}

/** Repositório em memória: mesma regra de protocolo, etapa e atraso do Drizzle. */
export class ChamadosRepositorioFalso extends ChamadosRepositorio {
  readonly internos: Interno[] = [];
  /** Códigos já usados por atendimentos/OS (o protocolo não pode repetir). */
  readonly codigosExternos: string[] = [];
  /** Pessoas cadastradas: condutores.id → { nome, telefone principal }. */
  readonly pessoas = new Map<string, { nome: string; telefone: string | null }>();
  /** Área (C4) de cada veículo: veiculoId → filial e setor. Sem entrada = sem área. */
  readonly areas = new Map<string, { filialId: string; departamentoId: string | null }>();
  /** Quantas vezes o próximo `criar` deve falhar com protocolo duplicado. */
  falhasDeProtocolo = 0;

  get linhas(): ChamadoResposta[] {
    return this.internos.map((i) => i.chamado);
  }

  async categorias() {
    return CATEGORIAS_FALSAS;
  }

  private comAtraso(c: ChamadoResposta, agora: Date): ChamadoResposta {
    return { ...c, atrasado: atrasado({ etapa: c.etapa, prazoEm: c.prazoEm, agora }) };
  }

  async listar(f: FiltrosChamados, visao: VisaoChamados, agora: Date) {
    return this.linhas
      .map((c) => this.comAtraso(c, agora))
      .filter(
        (c) =>
          (!f.veiculoId || c.veiculoId === f.veiculoId) &&
          (!f.abertoPor || c.abertoPor === f.abertoPor) &&
          (!f.status || c.status === f.status) &&
          (!f.etapa || STATUS_DA_ETAPA[f.etapa].includes(c.status)) &&
          (f.atrasado === undefined || c.atrasado === f.atrasado) &&
          (!f.responsavel || c.responsavel === f.responsavel) &&
          ((!!visao.autorId && c.abertoPor === visao.autorId) ||
            dentroDaRestricao(c, visao.area)) &&
          (!f.desde ||
            (f.etapa === 'resolvido'
              ? (c.resolvidoEm ?? new Date(0)) >= f.desde
              : c.abertoEm >= f.desde)) &&
          (!f.atendimentoId || c.atendimentoId === f.atendimentoId),
      )
      .sort((a, b) => b.abertoEm.getTime() - a.abertoEm.getTime())
      .slice(f.offset, f.offset + f.limite);
  }

  async porId(id: string, agora: Date) {
    const c = this.linhas.find((x) => x.id === id);
    return c ? this.comAtraso(c, agora) : null;
  }

  async porIdMensagem(idMensagem: string, agora: Date) {
    const c = this.linhas.find((x) => x.idMensagem === idMensagem);
    return c ? this.comAtraso(c, agora) : null;
  }

  async criar(d: NovoChamado, agora: Date) {
    if (this.falhasDeProtocolo > 0) {
      this.falhasDeProtocolo--;
      throw erroProtocoloDuplicado();
    }
    const dia = diaCodigoOs(agora);
    const usados = [...this.linhas.map((c) => c.protocolo), ...this.codigosExternos]
      .filter((c) => c.startsWith(`OS-${dia}-`))
      .sort();
    const categoria = CATEGORIAS_FALSAS.find((c) => c.id === d.categoriaId);
    const autor = this.pessoas.get(d.abertoPor);
    const chaves = new Map<string, ArquivoEvidencia>();
    const evidencias = d.evidencias.map((e) => {
      const id = randomUUID();
      chaves.set(id, { chave: e.chave, mimetype: e.mimetype, nome: e.nome });
      return {
        id,
        tipo: e.tipo,
        nome: e.nome,
        sha256: e.sha256,
        mimetype: e.mimetype,
        tamanhoBytes: e.tamanhoBytes,
        criadoEm: agora,
      };
    });
    const foto = d.evidencias.find((e) => e.tipo === 'foto');
    const prazoEm = d.prazoEm ?? new Date(agora.getTime() + d.slaHoras * 3_600_000);
    const novo: ChamadoResposta = {
      id: d.id,
      veiculoId: d.veiculoId,
      abertoPor: d.abertoPor,
      canal: d.canal,
      categoria: d.categoria,
      prioridade: d.prioridade,
      status: 'aberto',
      slaHoras: d.slaHoras,
      responsavel: null,
      descricao: d.descricao,
      abertoEm: agora,
      resolvidoEm: null,
      idMensagem: d.idMensagem,
      atendimentoId: d.atendimentoId,
      temFoto: foto !== undefined,
      fotoSha256: foto?.sha256 ?? null,
      simulado: false,
      protocolo: protocoloDoChamado(agora, usados.at(-1) ?? null),
      etapa: 'novo',
      categoriaId: d.categoriaId,
      categoriaNome: categoria?.nome ?? null,
      prazoDias: categoria?.prazoDias ?? 1,
      prazoEm,
      emTratamentoEm: null,
      atrasado: false,
      autor: autor ? { pessoaId: d.abertoPor, nome: autor.nome } : null,
      placa: d.veiculoId ? 'TST1A23' : null,
      filialId: (d.veiculoId && this.areas.get(d.veiculoId)?.filialId) || null,
      departamentoId: (d.veiculoId && this.areas.get(d.veiculoId)?.departamentoId) || null,
      evidencias,
      historico: [this.evento(d.abertura, agora)],
    };
    this.internos.push({ chamado: novo, chaves });
    return novo;
  }

  private evento(e: EventoHistorico, em: Date) {
    return {
      em,
      atorNome: e.atorNome,
      deEtapa: e.deStatus ? etapaDoChamado(e.deStatus) : null,
      paraEtapa: e.paraStatus ? etapaDoChamado(e.paraStatus) : null,
      responsavel: e.responsavel,
      texto: e.texto,
    };
  }

  async atualizar(id: string, m: MudancaChamado, evento: EventoHistorico, agora: Date) {
    const interno = this.internos.find((i) => i.chamado.id === id)!;
    const c = { ...interno.chamado, ...m };
    c.etapa = etapaDoChamado(c.status);
    c.historico = [...c.historico, this.evento(evento, agora)];
    interno.chamado = c;
    return { chamado: this.comAtraso(c, agora), historicoId: randomUUID() };
  }

  async evidencia(chamadoId: string, evidenciaId: string) {
    return this.internos.find((i) => i.chamado.id === chamadoId)?.chaves.get(evidenciaId) ?? null;
  }

  async contatoDoAutor(abertoPor: string): Promise<ContatoAutor | null> {
    const p = this.pessoas.get(abertoPor);
    return p?.telefone ? { pessoaId: abertoPor, telefone: p.telefone } : null;
  }
}
