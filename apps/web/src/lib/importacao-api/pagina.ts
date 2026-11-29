// Dados da página /importacao: última importação de cada fonte, histórico recente, empresas
// e filiais (mapa de unidades). Erro da API vira mensagem (estado de erro), nunca exceção.
import { ApiError, type Empresa, type Filial, type Importacao, type ImportacaoApi } from './api';
import { CARTOES_FONTE, type FonteCartao } from './apresentacao';

export const HISTORICO_MAX = 10;

export interface DadosImportacao {
  ultimas: Record<FonteCartao, Importacao | null>;
  historico: Importacao[];
  empresas: Empresa[];
  filiais: Filial[];
  /** Falha ao listar as importações (a página mostra a mensagem da API). */
  erro: string | null;
  /** Falha só nas filiais/empresas (o resto da página continua). */
  erroEstrutura: string | null;
}

function mensagem(e: unknown, padrao: string): string {
  return e instanceof ApiError ? e.message : padrao;
}

export async function carregarImportacao(api: ImportacaoApi): Promise<DadosImportacao> {
  const ultimas = Object.fromEntries(CARTOES_FONTE.map((c) => [c.fonte, null])) as Record<
    FonteCartao,
    Importacao | null
  >;
  const dados: DadosImportacao = {
    ultimas,
    historico: [],
    empresas: [],
    filiais: [],
    erro: null,
    erroEstrutura: null,
  };

  const [listas, estrutura] = await Promise.allSettled([
    Promise.all([
      api.listar({ limite: HISTORICO_MAX }),
      ...CARTOES_FONTE.map((c) => api.listar({ fonte: c.fonte, limite: 1 })),
    ]),
    Promise.all([api.empresas(), api.filiais()]),
  ]);

  if (listas.status === 'fulfilled') {
    const [historico, ...porFonte] = listas.value;
    dados.historico = historico;
    CARTOES_FONTE.forEach((c, i) => {
      ultimas[c.fonte] = porFonte[i]?.[0] ?? null;
    });
  } else {
    dados.erro = mensagem(listas.reason, 'Não foi possível carregar as importações.');
  }

  if (estrutura.status === 'fulfilled') {
    [dados.empresas, dados.filiais] = estrutura.value;
  } else {
    dados.erroEstrutura = mensagem(estrutura.reason, 'Não foi possível carregar as filiais.');
  }
  return dados;
}
