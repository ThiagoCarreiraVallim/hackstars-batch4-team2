import { randomUUID } from 'node:crypto';
import { can } from '@frota/auth';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { EvidenciasService } from '../armazenamento/evidencias.service';
import { atorId, type Autenticado } from '../auth/usuario-atual';
import { AuditoriaService } from '../core/auditoria.service';
import { FichaVeiculoRepositorio, type DocumentoCrlv } from './ficha.repositorio';
import { MIMETYPES_CRLV, type CrlvMetadados, type EnviarCrlv } from './ficha.schema';
import { FichaVeiculoService, crlvMetadados } from './ficha.service';

export interface ArquivoCrlv {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

const NAO_ENCONTRADO = 'CRLV não encontrado.';
const EXTENSOES: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

/**
 * CRLV do veículo (F01): envio pela gestão (documentos:enviar), liberação para o condutor
 * (veiculos:editar) e leitura. O condutor só vê se estiver vinculado ao veículo e o CRLV estiver
 * liberado; senão, 404 (não revela que existe). É a única rota de download
 * (`GET /veiculos/:id/crlv/arquivo`), usada pela ficha, pelo /cadastro e pelo /campo.
 */
@Injectable()
export class CrlvService {
  constructor(
    private readonly repo: FichaVeiculoRepositorio,
    private readonly ficha: FichaVeiculoService,
    private readonly evidencias: EvidenciasService,
    private readonly auditoria: AuditoriaService,
  ) {}

  private async atual(veiculoId: string): Promise<DocumentoCrlv | undefined> {
    const [crlv] = await this.repo.crlvs([veiculoId]);
    return crlv;
  }

  async enviar(
    veiculoId: string,
    arquivo: ArquivoCrlv | undefined,
    campos: EnviarCrlv,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<CrlvMetadados> {
    await this.ficha.veiculo(veiculoId, usuario);
    if (!arquivo) throw new BadRequestException('Envie o arquivo no campo "arquivo".');
    if (!(MIMETYPES_CRLV as readonly string[]).includes(arquivo.mimetype)) {
      throw new UnsupportedMediaTypeException('O CRLV precisa ser PDF, JPEG ou PNG.');
    }
    const anterior = await this.atual(veiculoId);
    const id = anterior?.id ?? randomUUID();
    const gravada = await this.evidencias.gravar(
      'documentos',
      id,
      arquivo.buffer,
      arquivo.mimetype,
      campos.sha256,
    );
    const salvo = await this.repo.salvarCrlv({
      id,
      veiculoId,
      vencimento: campos.vencimento,
      exercicio: campos.exercicio ?? anterior?.exercicio ?? null,
      url: gravada.chave,
      sha256: gravada.sha256,
      mimetype: gravada.mimetype,
      enviadoEm: agora,
      // arquivo novo volta a "não liberado"; o mesmo arquivo mantém a liberação
      liberadoCondutor: anterior?.sha256 === gravada.sha256 && anterior.liberadoCondutor,
    });
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'documento.crlv_enviado',
      entidade: 'veiculo',
      entidadeId: veiculoId,
      dados: {
        documentoId: salvo.id,
        sha256: salvo.sha256,
        vencimento: campos.vencimento.toISOString().slice(0, 10),
      },
    });
    return crlvMetadados(salvo, agora);
  }

  async liberar(
    veiculoId: string,
    liberado: boolean,
    usuario: Autenticado,
    agora = new Date(),
  ): Promise<CrlvMetadados> {
    await this.ficha.veiculo(veiculoId, usuario);
    const crlv = await this.atual(veiculoId);
    if (!crlv?.url) throw new UnprocessableEntityException('Envie o CRLV antes de liberar.');
    const salvo = await this.repo.liberarCrlv(veiculoId, liberado, agora);
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: liberado ? 'documento.crlv_liberado' : 'documento.crlv_revogado',
      entidade: 'veiculo',
      entidadeId: veiculoId,
      dados: { documentoId: crlv.id },
    });
    return crlvMetadados(salvo, agora);
  }

  /** Gestão com documentos:ler vê sempre; os demais só vinculados e com o CRLV liberado. */
  private async visivel(veiculoId: string, usuario: Autenticado): Promise<DocumentoCrlv> {
    const gestao = can({ roles: usuario.papeis, scopes: usuario.escopos }, 'documentos:ler');
    if (gestao) await this.ficha.veiculo(veiculoId, usuario);
    const crlv = await this.atual(veiculoId);
    if (!crlv) throw new NotFoundException(NAO_ENCONTRADO);
    if (gestao) return crlv;
    if (!usuario.condutorId || !crlv.url || !crlv.liberadoCondutor) {
      throw new NotFoundException(NAO_ENCONTRADO);
    }
    const vinculos = await this.repo.vinculos([veiculoId]);
    if (!vinculos.some((v) => v.pessoaId === usuario.condutorId)) {
      throw new NotFoundException(NAO_ENCONTRADO);
    }
    return crlv;
  }

  async metadados(veiculoId: string, usuario: Autenticado, agora = new Date()) {
    return crlvMetadados(await this.visivel(veiculoId, usuario), agora);
  }

  async arquivo(veiculoId: string, usuario: Autenticado) {
    const crlv = await this.visivel(veiculoId, usuario);
    const conteudo = crlv.url ? await this.evidencias.ler(crlv.url) : null;
    if (!conteudo) throw new NotFoundException('Arquivo do CRLV não encontrado.');
    await this.auditoria.registrar({
      atorId: atorId(usuario),
      acao: 'veiculo.crlv_baixado',
      entidade: 'veiculo',
      entidadeId: veiculoId,
      dados: { documentoId: crlv.id },
    });
    const mimetype = crlv.mimetype ?? 'application/octet-stream';
    const extensao = EXTENSOES[mimetype] ?? 'bin';
    return { conteudo, mimetype, sha256: crlv.sha256, nome: `CRLV-${crlv.placa}.${extensao}` };
  }
}
