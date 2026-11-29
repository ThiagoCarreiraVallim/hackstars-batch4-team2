import { createHash } from 'node:crypto';
import type { ErroImportacao } from '@frota/db';
import {
  importarCustoOperacional,
  importarRelacaoVeiculos,
  lerXlsx,
  type Aba,
  type ErroPlanilha,
} from '@frota/integrations';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditoriaService } from '../core/auditoria.service';
import { ImportacoesRepositorio } from './importacoes.repositorio';
import type { ArquivoEnviado, EnviarImportacao, FiltrosImportacoes } from './importacoes.schema';

export const TAMANHO_MAXIMO = 5 * 1024 * 1024;

/**
 * A planilha "Relação de veículos" traz placa e CNH reais e casa veículo pela placa e pessoa
 * pela CNH. Num banco que já recebeu o Prime pseudonimizado ela recriaria a frota com placas
 * reais ao lado da fictícia: aí a atualização é pelo importar:prime.
 */
export const PLANILHA_FROTA_COM_PRIME =
  'Este banco já tem a frota carregada do Prime (pseudonimizada). A planilha "Relação de ' +
  'veículos" traz placas e CNHs reais e criaria a frota de novo com dado real; atualize os ' +
  'veículos pelo importar:prime (docs/DADOS-REAIS.md).';

/** Erro da planilha → formato do `importacoes.erros` (aba no texto). */
export function paraErros(erros: ErroPlanilha[]): ErroImportacao[] {
  return erros.map((e) => ({ linha: e.linha, mensagem: `[${e.aba}] ${e.mensagens.join('; ')}` }));
}

@Injectable()
export class ImportacoesService {
  constructor(
    private readonly repo: ImportacoesRepositorio,
    private readonly auditoria: AuditoriaService,
  ) {}

  listar(filtros: FiltrosImportacoes) {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string) {
    const i = await this.repo.porId(id);
    if (!i) throw new NotFoundException('Importação não encontrada.');
    return i;
  }

  async enviar(
    arquivo: ArquivoEnviado | undefined,
    dados: EnviarImportacao,
    atorId: string,
    agora = new Date(),
  ) {
    if (!arquivo?.buffer?.length)
      throw new BadRequestException('Envie o arquivo no campo "arquivo".');
    if (arquivo.size > TAMANHO_MAXIMO) throw new BadRequestException('Arquivo acima de 5 MB.');
    if (dados.fonte === 'planilha_frota' && (await this.repo.temDadosPrime())) {
      throw new ConflictException(PLANILHA_FROTA_COM_PRIME);
    }
    const sha256 = createHash('sha256').update(arquivo.buffer).digest('hex');
    if (dados.aplicar) {
      const anterior = await this.repo.jaImportado(sha256);
      if (anterior) {
        throw new ConflictException(`Este arquivo já foi importado (importação ${anterior.id}).`);
      }
    }
    if (dados.filialId && !(await this.repo.filialExiste(dados.filialId))) {
      throw new BadRequestException('filial_id não existe.');
    }

    let abas: Aba[];
    try {
      abas = await lerXlsx(arquivo.buffer);
    } catch {
      throw new BadRequestException('Arquivo não é uma planilha .xlsx válida.');
    }
    const resultado =
      dados.fonte === 'planilha_frota'
        ? importarRelacaoVeiculos(abas)
        : importarCustoOperacional(abas, { ano: dados.ano! });
    const erros = paraErros(resultado.erros);
    const aplicar = dados.aplicar && resultado.validos.length > 0;

    const importacao = await this.repo.registrar(
      {
        fonte: dados.fonte,
        situacao: aplicar ? 'importada' : resultado.validos.length > 0 ? 'validada' : 'falhou',
        arquivoNome: arquivo.originalname,
        sha256,
        competencia: dados.ano ? new Date(Date.UTC(dados.ano, 0, 1)) : null,
        linhasTotal: resultado.totalLinhas,
        linhasValidas: resultado.validos.length,
        linhasErro: resultado.erros.length,
        erros,
        enviadoPor: atorId,
      },
      agora,
    );

    let aplicacao = null;
    if (aplicar) {
      aplicacao =
        dados.fonte === 'planilha_frota'
          ? await this.repo.aplicarRelacaoVeiculos(resultado.validos as never, importacao.id, agora)
          : await this.repo.aplicarOrcamento(
              resultado.validos as never,
              dados.filialId!,
              importacao.id,
              atorId,
              agora,
            );
      await this.auditoria.registrar({
        atorId,
        acao: `importacao.${dados.fonte}`,
        entidade: 'importacao',
        entidadeId: importacao.id,
        origem: 'importacao',
        dados: {
          arquivo: arquivo.originalname,
          sha256,
          totalLinhas: resultado.totalLinhas,
          validos: resultado.validos.length,
          erros: resultado.erros.length,
          criados: aplicacao.criados,
          atualizados: aplicacao.atualizados,
        },
      });
    }

    return {
      importacao,
      // prévia: as linhas válidas normalizadas (sem CNH em claro) e os erros por linha
      previa: resultado.validos.slice(0, 200).map(semDadoPessoal),
      erros: resultado.erros,
      aplicada: aplicar,
      aplicacao,
    };
  }
}

/** CNH sai só com o final na prévia (LGPD). */
function semDadoPessoal<T>(linha: T): T {
  const l = linha as { condutor?: { cnh: string | null } | null };
  if (!l.condutor?.cnh) return linha;
  return { ...linha, condutor: { ...l.condutor, cnh: `*******${l.condutor.cnh.slice(-4)}` } };
}
