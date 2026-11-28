import { situacaoVencimento } from '@frota/domain';
import { Injectable, NotFoundException } from '@nestjs/common';
import { dataIso } from '../comum/consulta';
import { AuditoriaService } from '../core/auditoria.service';
import { diferencas } from '../veiculos/veiculos.service';
import { MultasDocumentosRepositorio } from './multas-documentos.repositorio';
import type {
  AtualizarDocumento,
  AtualizarMulta,
  CriarDocumento,
  CriarMulta,
  DocumentoLinha,
  DocumentoResposta,
  FiltrosDocumentos,
  FiltrosMultas,
  MultaLinha,
  MultaResposta,
} from './multas-documentos.schema';

const ALERTA = new Set(['vencido', 'vencendo']);

@Injectable()
export class MultasDocumentosService {
  constructor(
    private readonly repo: MultasDocumentosRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  private multa(m: MultaLinha, agora: Date, dias = 7): MultaResposta {
    const prazos = [m.prazoIndicacao, m.prazoRecurso].filter((p): p is Date => !!p);
    const proximo = prazos.sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
    return {
      ...m,
      prazoRecurso: dataIso(m.prazoRecurso),
      prazoIndicacao: dataIso(m.prazoIndicacao),
      prazoSituacao:
        m.status === 'recebida' && proximo ? situacaoVencimento(proximo, agora, dias) : null,
    };
  }

  private documento(d: DocumentoLinha, agora: Date): DocumentoResposta {
    return {
      ...d,
      vencimento: dataIso(d.vencimento),
      situacaoVencimento: situacaoVencimento(d.vencimento, agora, d.prazoEnvioDias),
    };
  }

  async multas({ limite, offset, prazo, diasAlerta, ...f }: FiltrosMultas, agora = new Date()) {
    const todas = (await this.repo.multas(f)).map((m) => this.multa(m, agora, diasAlerta));
    const filtradas = prazo
      ? todas.filter((m) => m.prazoSituacao && ALERTA.has(m.prazoSituacao.situacao))
      : todas;
    return filtradas.slice(offset, offset + limite);
  }

  async multaDetalhe(id: string, agora = new Date()) {
    const m = await this.repo.multaPorId(id);
    if (!m) throw new NotFoundException('Multa não encontrada.');
    return this.multa(m, agora);
  }

  async criarMulta(d: CriarMulta, atorId: string, agora = new Date()) {
    const m = await this.repo.criarMulta(d, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'multa.criada',
      entidade: 'multa',
      entidadeId: m.id,
      dados: { depois: m },
    });
    return this.multa(m, agora);
  }

  async atualizarMulta(id: string, d: AtualizarMulta, atorId: string, agora = new Date()) {
    const antes = await this.repo.multaPorId(id);
    if (!antes) throw new NotFoundException('Multa não encontrada.');
    const depois = await this.repo.atualizarMulta(id, d, agora);
    if (!depois) throw new NotFoundException('Multa não encontrada.');
    await this.auditoria.registrar({
      atorId,
      acao: 'multa.atualizada',
      entidade: 'multa',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return this.multa(depois, agora);
  }

  async documentos({ limite, offset, vencimento, ...f }: FiltrosDocumentos, agora = new Date()) {
    const todos = (await this.repo.documentos(f)).map((d) => this.documento(d, agora));
    const filtrados = todos.filter((d) => {
      const s = d.situacaoVencimento.situacao;
      if (!vencimento) return true;
      if (vencimento === 'alerta') return ALERTA.has(s);
      return s === vencimento;
    });
    return filtrados.slice(offset, offset + limite);
  }

  async documentoDetalhe(id: string, agora = new Date()) {
    const d = await this.repo.documentoPorId(id);
    if (!d) throw new NotFoundException('Documento não encontrado.');
    return this.documento(d, agora);
  }

  async criarDocumento(d: CriarDocumento, atorId: string, agora = new Date()) {
    const doc = await this.repo.criarDocumento(d, agora);
    await this.auditoria.registrar({
      atorId,
      acao: 'documento.criado',
      entidade: 'documento',
      entidadeId: doc.id,
      dados: { depois: doc },
    });
    return this.documento(doc, agora);
  }

  async atualizarDocumento(id: string, d: AtualizarDocumento, atorId: string, agora = new Date()) {
    const antes = await this.repo.documentoPorId(id);
    if (!antes) throw new NotFoundException('Documento não encontrado.');
    const depois = await this.repo.atualizarDocumento(id, d, agora);
    if (!depois) throw new NotFoundException('Documento não encontrado.');
    await this.auditoria.registrar({
      atorId,
      acao: 'documento.atualizado',
      entidade: 'documento',
      entidadeId: id,
      dados: { mudancas: diferencas(antes, depois) },
    });
    return this.documento(depois, agora);
  }
}
