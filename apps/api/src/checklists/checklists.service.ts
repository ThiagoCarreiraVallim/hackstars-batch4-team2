import { randomUUID } from 'node:crypto';
import { decidirBloqueioAbastecimento, estadoBloqueioCartao } from '@frota/domain';
import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { repetido, type Repetido } from '../comum/idempotencia.interceptor';
import { AuditoriaService } from '../core/auditoria.service';
import {
  ChecklistsRepositorio,
  type FotoNova,
  type ModeloChecklist,
  type VeiculoChecklist,
} from './checklists.repositorio';
import type {
  ChecklistResposta,
  CriarChecklist,
  EnviarFoto,
  FiltrosChecklists,
  FotoChecklist,
  FotoResposta,
  Liberacao,
  RevisarChecklist,
} from './checklists.schema';
import { PRIME, type PrimeOpcional } from './prime';

export interface ArquivoEnviado {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

/** Posição da i-ésima foto: a informada ou a i-ésima exigida pelo modelo (extra_N depois). */
export function posicaoDaFoto(
  foto: { posicao?: string },
  i: number,
  modelo: ModeloChecklist | null,
) {
  const posicao = foto.posicao ?? modelo?.fotosExigidas[i]?.posicao ?? `extra_${i + 1}`;
  const exigida = modelo?.fotosExigidas.find((f) => f.posicao === posicao);
  return { posicao, fotoExigidaId: exigida?.id ?? null };
}

@Injectable()
export class ChecklistsService {
  constructor(
    private readonly repo: ChecklistsRepositorio,
    private readonly evidencias: EvidenciasService,
    private readonly auditoria: AuditoriaService,
    @Inject(PRIME) private readonly prime: PrimeOpcional,
  ) {}

  listar(filtros: FiltrosChecklists): Promise<ChecklistResposta[]> {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string): Promise<ChecklistResposta> {
    const c = await this.repo.porId(id);
    if (!c) throw new NotFoundException('Checklist não encontrado.');
    return c;
  }

  async ultimo(veiculoId: string): Promise<ChecklistResposta> {
    const c = await this.repo.ultimoDoVeiculo(veiculoId);
    if (!c) throw new NotFoundException('Nenhum checklist deste veículo.');
    return c;
  }

  /**
   * Registra o checklist, guarda as fotos (SHA-256 conferido) e libera o veículo na hora:
   * entra `pendente` de revisão (R10) e a validação por IA das fotos fica `pendente`.
   */
  async registrar(
    { fotos, km, modeloId, realizadoEm, ...dados }: CriarChecklist,
    ator: string,
    agora = new Date(),
  ): Promise<ChecklistResposta | Repetido<ChecklistResposta>> {
    if (dados.idMensagem) {
      const existente = await this.repo.porIdMensagem(dados.idMensagem);
      if (existente) return repetido(existente);
    }
    const veiculo = await this.repo.veiculo(dados.veiculoId);
    if (!veiculo) throw new NotFoundException('Veículo não encontrado.');
    const modelo = await this.repo.modelo(modeloId);
    if (modeloId && !modelo) throw new NotFoundException('Modelo de checklist não encontrado.');

    const id = randomUUID();
    const gravadas: FotoNova[] = [];
    for (const [i, foto] of fotos.entries())
      gravadas.push(await this.gravarFoto(id, foto, i, modelo, agora));

    const checklist = await this.repo.criar(
      {
        ...dados,
        id,
        km: km ?? veiculo.kmAtual,
        kmInformado: km != null,
        modelo,
        realizadoEm: realizadoEm ?? agora,
        fotos: gravadas,
      },
      agora,
    );
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'checklist.registrado',
      entidade: 'checklist',
      entidadeId: id,
      dados: {
        veiculoId: veiculo.id,
        km: checklist.km,
        fotos: gravadas.map((f) => ({ posicao: f.posicao, sha256: f.sha256 })),
        itensNok: checklist.itensNok.length,
        revisao: 'pendente',
        atendimentoId: checklist.atendimentoId,
      },
    });
    const liberacao = await this.liberar(veiculo, ator, agora);
    return { ...checklist, liberacao };
  }

  private async gravarFoto(
    checklistId: string,
    foto: FotoChecklist,
    i: number,
    modelo: ModeloChecklist | null,
    agora: Date,
  ): Promise<FotoNova> {
    const gravada = await this.evidencias.gravarBase64('checklists', checklistId, foto);
    return {
      ...gravada,
      ...posicaoDaFoto(foto, i, modelo),
      capturadaEm: foto.capturadaEm ?? agora,
      latitude: foto.latitude ?? null,
      longitude: foto.longitude ?? null,
    };
  }

  /** F04: checklist em dia solta o cartão travado POR CHECKLIST (bloqueio manual fica). */
  private async liberar(v: VeiculoChecklist, ator: string, agora: Date): Promise<Liberacao | null> {
    const estado = estadoBloqueioCartao({ status: v.cartaoStatus, motivo: v.cartaoMotivo });
    const decisao = decidirBloqueioAbastecimento({ ultimoChecklistEm: agora, agora, estado });
    if (estado === 'bloqueado_outro_motivo') {
      return { cartao: 'mantido', motivo: decisao.motivo, prime: false };
    }
    if (decisao.acao !== 'liberar') return null;

    let sucesso = true;
    let respostaPrime: unknown = { prime: 'nao_configurado' };
    if (this.prime) {
      try {
        respostaPrime = await this.prime.liberarAbastecimento(v.placa);
      } catch (erro) {
        sucesso = false;
        respostaPrime = { erro: (erro as Error).message };
      }
    }
    await this.repo.liberarCartao(
      { veiculoId: v.id, motivo: decisao.motivo, sucesso, respostaPrime },
      agora,
    );
    await this.auditoria.registrar({
      atorId: ator,
      acao: sucesso ? 'cartao.liberado' : 'cartao.liberacao_falhou',
      entidade: 'veiculo',
      entidadeId: v.id,
      origem: 'sistema',
      dados: { motivo: decisao.motivo, prime: Boolean(this.prime) },
    });
    return sucesso
      ? { cartao: 'liberado', motivo: decisao.motivo, prime: Boolean(this.prime) }
      : { cartao: 'mantido', motivo: 'Prime não respondeu; tente de novo.', prime: true };
  }

  /** Upload multipart de uma foto (PWA/web). Mesmo arquivo de novo = mesma foto (200). */
  async enviarFoto(
    checklistId: string,
    arquivo: ArquivoEnviado | undefined,
    campos: EnviarFoto,
    ator: string,
    agora = new Date(),
  ): Promise<FotoResposta> {
    const checklist = await this.detalhe(checklistId);
    if (!arquivo) throw new BadRequestException('Envie o arquivo no campo "arquivo".');
    const gravada = await this.evidencias.gravar(
      'checklists',
      checklistId,
      arquivo.buffer,
      arquivo.mimetype,
      campos.sha256,
    );
    const modelo = checklist.modeloId ? await this.repo.modelo(checklist.modeloId) : null;
    const foto = await this.repo.adicionarFoto(checklistId, {
      ...gravada,
      ...posicaoDaFoto({ posicao: campos.posicao }, 0, modelo),
      capturadaEm: campos.capturadaEm ?? agora,
      latitude: campos.latitude ?? null,
      longitude: campos.longitude ?? null,
    });
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'checklist.foto_enviada',
      entidade: 'checklist',
      entidadeId: checklistId,
      dados: { fotoId: foto.id, posicao: foto.posicao, sha256: foto.sha256 },
    });
    return foto;
  }

  async arquivoDaFoto(fotoId: string) {
    const foto = await this.repo.foto(fotoId);
    const conteudo = foto ? await this.evidencias.ler(foto.chave) : null;
    if (!foto || !conteudo) throw new NotFoundException('Foto não encontrada.');
    return { conteudo, mimetype: foto.mimetype };
  }

  /** R10: a gestão aprova ou recusa e pode apontar danos. */
  async revisar(id: string, revisao: RevisarChecklist, ator: string, agora = new Date()) {
    const antes = await this.detalhe(id);
    const depois = await this.repo.revisar(id, revisao, ator, agora);
    if (!depois) throw new NotFoundException('Checklist não encontrado.');
    await this.auditoria.registrar({
      atorId: ator,
      acao: 'checklist.revisado',
      entidade: 'checklist',
      entidadeId: id,
      dados: { antes: antes.revisao, depois: revisao.situacao, danos: revisao.danos.length },
    });
    for (const dano of depois.danos.filter((d) => !antes.danos.some((a) => a.id === d.id))) {
      await this.auditoria.registrar({
        atorId: ator,
        acao: 'dano.apontado',
        entidade: 'dano',
        entidadeId: dano.id,
        dados: { checklistId: id, veiculoId: depois.veiculoId, posicao: dano.posicao },
      });
    }
    return depois;
  }
}
