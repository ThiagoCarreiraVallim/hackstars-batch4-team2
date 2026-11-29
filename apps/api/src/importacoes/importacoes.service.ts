import { createHash } from 'node:crypto';
import type { ErroImportacao } from '@frota/db';
import {
  TAMANHO_MINIMO_CHAVE,
  criarAnonimizador,
  gerarModeloPlanilha,
  importarBasePessoas,
  importarCustoOperacional,
  importarRelacaoVeiculos,
  importarUnidades,
  lerCsvUnidades,
  lerXlsx,
  type Aba,
  type ErroPlanilha,
  type LinhaCustoOperacional,
  type LinhaPessoa,
  type LinhaRelacaoVeiculo,
  type LinhaUnidade,
  type ResultadoPlanilha,
} from '@frota/integrations';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Config } from '../config/config';
import { AuditoriaService } from '../core/auditoria.service';
import { CONFIG } from '../core/tokens';
import { ImportacoesRepositorio } from './importacoes.repositorio';
import type {
  ArquivoEnviado,
  EnviarImportacao,
  FiltrosImportacoes,
  FontePlanilha,
  ResultadoAplicacao,
} from './importacoes.schema';
import { PessoasRepositorio } from './pessoas.repositorio';
import { UnidadesRepositorio } from './unidades.repositorio';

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

export const PESSOAS_SEM_CHAVE =
  'Importação de pessoas desligada: configure a chave de pseudonimização no servidor.';

/** Erro da planilha → formato do `importacoes.erros` (aba no texto). */
export function paraErros(erros: ErroPlanilha[]): ErroImportacao[] {
  return erros.map((e) => ({ linha: e.linha, mensagem: `[${e.aba}] ${e.mensagens.join('; ')}` }));
}

const ehCsv = (a: ArquivoEnviado) => /\.csv$/i.test(a.originalname) || /csv/i.test(a.mimetype);

type Linha = LinhaRelacaoVeiculo | LinhaCustoOperacional | LinhaPessoa | LinhaUnidade;

@Injectable()
export class ImportacoesService {
  constructor(
    private readonly repo: ImportacoesRepositorio,
    private readonly pessoas: PessoasRepositorio,
    private readonly unidades: UnidadesRepositorio,
    private readonly auditoria: AuditoriaService,
    @Inject(CONFIG) private readonly config: Pick<Config, 'PRIME_ANONIMIZACAO_CHAVE'>,
  ) {}

  listar(filtros: FiltrosImportacoes) {
    return this.repo.listar(filtros);
  }

  async detalhe(id: string) {
    const i = await this.repo.porId(id);
    if (!i) throw new NotFoundException('Importação não encontrada.');
    return i;
  }

  modelo(fonte: FontePlanilha) {
    return gerarModeloPlanilha(fonte);
  }

  async enviar(
    arquivo: ArquivoEnviado | undefined,
    dados: EnviarImportacao,
    atorId: string,
    agora = new Date(),
  ) {
    // a chave é conferida antes de qualquer leitura do arquivo (LGPD)
    const chave = this.config.PRIME_ANONIMIZACAO_CHAVE;
    if (dados.fonte === 'planilha_pessoas' && (!chave || chave.length < TAMANHO_MINIMO_CHAVE)) {
      throw new ServiceUnavailableException(PESSOAS_SEM_CHAVE);
    }
    if (!arquivo?.buffer?.length)
      throw new BadRequestException('Envie o arquivo no campo "arquivo".');
    if (arquivo.size > TAMANHO_MAXIMO) throw new BadRequestException('Arquivo acima de 5 MB.');
    const csv = ehCsv(arquivo);
    if (csv && dados.fonte !== 'planilha_unidades') {
      throw new BadRequestException(
        'Arquivo .csv só é aceito no mapa de unidades (planilha_unidades); envie .xlsx.',
      );
    }
    if (dados.fonte === 'planilha_frota' && (await this.repo.temDadosPrime())) {
      throw new ConflictException(PLANILHA_FROTA_COM_PRIME);
    }
    const empresa =
      dados.fonte === 'planilha_pessoas'
        ? await this.pessoas.codigoEmpresa(dados.empresaId!)
        : null;
    if (dados.fonte === 'planilha_pessoas' && !empresa) {
      throw new BadRequestException('empresa_id não existe.');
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
      abas = csv ? lerCsvUnidades(arquivo.buffer) : await lerXlsx(arquivo.buffer);
    } catch {
      throw new BadRequestException(
        csv ? 'Arquivo não é um .csv válido.' : 'Arquivo não é uma planilha .xlsx válida.',
      );
    }
    const resultado = this.ler(abas, dados, empresa, chave);
    const erros = paraErros(resultado.erros);
    const aplicar = dados.aplicar && resultado.validos.length > 0;

    const importacao = await this.repo.registrar(
      {
        fonte: dados.fonte,
        situacao: aplicar ? 'importada' : resultado.validos.length > 0 ? 'validada' : 'falhou',
        arquivoNome: arquivo.originalname,
        sha256,
        competencia:
          dados.fonte === 'planilha_orcamento' && dados.ano
            ? new Date(Date.UTC(dados.ano, 0, 1))
            : null,
        linhasTotal: resultado.totalLinhas,
        linhasValidas: resultado.validos.length,
        linhasErro: resultado.erros.length,
        erros,
        enviadoPor: atorId,
      },
      agora,
    );

    let aplicacao: ResultadoAplicacao | null = null;
    if (aplicar) {
      aplicacao = await this.aplicar(resultado.validos, dados, importacao.id, atorId, agora);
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
          avisos: resultado.avisos.length,
          criados: aplicacao.criados,
          atualizados: aplicacao.atualizados,
        },
      });
    }

    return {
      importacao,
      // prévia: as linhas válidas normalizadas, sem dado pessoal em claro
      previa: resultado.validos.slice(0, 200).map((l) => paraPrevia(dados.fonte, l)),
      erros: resultado.erros,
      avisos: resultado.avisos,
      aplicada: aplicar,
      aplicacao,
    };
  }

  private ler(
    abas: Aba[],
    dados: EnviarImportacao,
    empresa: string | null,
    chave: string | undefined,
  ): ResultadoPlanilha<Linha> {
    switch (dados.fonte) {
      case 'planilha_frota':
        return importarRelacaoVeiculos(abas);
      case 'planilha_orcamento':
        return importarCustoOperacional(abas, { ano: dados.ano!, valores: dados.valores });
      case 'planilha_pessoas':
        return importarBasePessoas(abas, {
          anonimizador: criarAnonimizador(chave!),
          empresa: empresa!,
        });
      case 'planilha_unidades':
        return importarUnidades(abas);
    }
  }

  private async aplicar(
    validos: Linha[],
    dados: EnviarImportacao,
    importacaoId: string,
    atorId: string,
    agora: Date,
  ): Promise<ResultadoAplicacao> {
    switch (dados.fonte) {
      case 'planilha_frota':
        return this.repo.aplicarRelacaoVeiculos(
          validos as LinhaRelacaoVeiculo[],
          importacaoId,
          agora,
        );
      case 'planilha_orcamento':
        return this.repo.aplicarOrcamento(
          validos as LinhaCustoOperacional[],
          dados.filialId!,
          importacaoId,
          atorId,
          agora,
        );
      case 'planilha_pessoas':
        return this.pessoas.aplicarBasePessoas(validos as LinhaPessoa[], dados.empresaId!, agora);
      case 'planilha_unidades': {
        const { alteradas, ...r } = await this.unidades.aplicarUnidades(
          validos as LinhaUnidade[],
          agora,
        );
        for (const a of alteradas) {
          await this.auditoria.registrar({
            atorId,
            acao: 'filial.cidade_alterada',
            entidade: 'filial',
            entidadeId: a.filialId,
            origem: 'importacao',
            dados: { filialId: a.filialId, de: a.de, para: a.para, importacaoId },
          });
        }
        return r;
      }
    }
  }
}

/** "99966912345678" → "+999 66 *****-5678". */
export function mascararTelefone(telefone: string | null): string | null {
  if (!telefone) return null;
  return `+${telefone.slice(0, 3)} ${telefone.slice(3, 5)} *****-${telefone.slice(-4)}`;
}

const mascararCnh = (cnh: string) => `*******${cnh.slice(-4)}`;

/** Linha da prévia: CNH só com o final; pessoa sem a chave e com telefone mascarado (LGPD). */
function paraPrevia(fonte: FontePlanilha, linha: Linha) {
  if (fonte === 'planilha_pessoas') {
    const { chaveAnonima: _chave, semIdentificador: _sem, ...p } = linha as LinhaPessoa;
    return { ...p, telefone: mascararTelefone(p.telefone), cnh: mascararCnh(p.cnh) };
  }
  const l = linha as { condutor?: { cnh: string | null } | null };
  if (!l.condutor?.cnh) return linha;
  return { ...linha, condutor: { ...l.condutor, cnh: mascararCnh(l.condutor.cnh) } };
}
