// Prepara a carga do Prime: lê (zod, R7), ANONIMIZA na hora e devolve só dado fictício +
// identificadores HMAC. Nada do dado pessoal original sai desta função: o que vai para o banco,
// para os erros e para o log é o resultado daqui. Sem I/O (a chave entra como parâmetro).
import {
  anonimizarAbastecimento,
  anonimizarCondutor,
  anonimizarVeiculo,
  criarAnonimizador,
  importarAbastecimentosPrime,
  importarCondutoresPrime,
  importarPrecosRedePrime,
  importarVeiculosPrime,
  type AbastecimentoPrime,
  type Anonimizador,
  type CondutorPrime,
  type PrecoRedePrime,
  type ResultadoPrime,
  type VeiculoPrime,
} from '@frota/integrations';
import type { ArquivoPrime, ArquivosPrime } from './importar-prime-pasta';
import type { ErroImportacao } from './schema';

/** Fictícios reservas para a rara colisão com um já gravado (o original não fica guardado). */
const ALTERNATIVAS = 4;

export interface VeiculoCarga extends VeiculoPrime {
  /** HMAC da placa original. */
  chave: string;
  /** placa (fictícia) + reservas, em ordem de preferência. */
  placas: string[];
}

export interface CondutorCarga extends CondutorPrime {
  chave: string;
  /** cpf (fictício) + reservas; vazio se a pessoa não tem CPF. */
  cpfs: string[];
}

export interface AbastecimentoCarga extends AbastecimentoPrime {
  arquivo: string;
  chaveVeiculo: string;
  placas: string[];
  /** null = transação sem condutor identificável. */
  chaveCondutor: string | null;
  cpfsCondutor: string[];
}

export interface PrecosCarga {
  arquivo: string;
  coletadoEm: Date;
  linhas: PrecoRedePrime[];
}

export interface CargaPrime {
  veiculos: VeiculoCarga[];
  condutores: CondutorCarga[];
  abastecimentos: AbastecimentoCarga[];
  precos: PrecosCarga[];
  /** Linhas rejeitadas (no formato de importacoes.erros); nunca com valor pessoal. */
  erros: ErroImportacao[];
  avisos: ErroImportacao[];
  linhasTotal: number;
  arquivos: number;
}

/** Chave da pessoa: CPF quando existe; sem CPF, empresa + registro no Prime. */
export function chavePessoa(
  a: Anonimizador,
  codigoEmpresa: number,
  cpf: string | null,
  registro: number | null,
): string | null {
  if (cpf) return a.identificador('pessoa', `cpf:${cpf}`);
  if (registro !== null) return a.identificador('pessoa', `prime:${codigoEmpresa}:${registro}`);
  return null;
}

const reservas = (gerar: (t: number) => string) =>
  Array.from({ length: ALTERNATIVAS }, (_, t) => gerar(t));

export function prepararCargaPrime(
  arquivos: ArquivosPrime,
  opcoes: { chave: string; codigoEmpresa: number; coletadoEmPadrao: Date },
): CargaPrime {
  const a = criarAnonimizador(opcoes.chave);
  const carga: CargaPrime = {
    veiculos: [],
    condutores: [],
    abastecimentos: [],
    precos: [],
    erros: arquivos.ilegiveis.map((i) => ({ linha: 0, mensagem: `${i.nome}: ${i.motivo}` })),
    avisos: [],
    linhasTotal: 0,
    arquivos: 0,
  };
  const juntar = <T>(arquivo: ArquivoPrime, r: ResultadoPrime<T>) => {
    carga.arquivos++;
    carga.linhasTotal += r.totalLinhas;
    for (const e of r.erros) {
      carga.erros.push({ linha: e.linha, mensagem: `${arquivo.nome}: ${e.mensagens.join('; ')}` });
    }
    for (const w of r.avisos) {
      carga.avisos.push({ linha: w.linha, mensagem: `${arquivo.nome}: ${w.mensagem}` });
    }
    return r.validos;
  };

  if (arquivos.veiculos) {
    for (const v of juntar(arquivos.veiculos, importarVeiculosPrime(arquivos.veiculos.json))) {
      carga.veiculos.push({
        ...anonimizarVeiculo(a, v),
        chave: a.identificador('veiculo', v.placa),
        placas: reservas((t) => a.placa(v.placa, t)),
      });
    }
  }
  if (arquivos.condutores) {
    for (const c of juntar(
      arquivos.condutores,
      importarCondutoresPrime(arquivos.condutores.json),
    )) {
      carga.condutores.push({
        ...anonimizarCondutor(a, c),
        chave: chavePessoa(a, opcoes.codigoEmpresa, c.cpf, c.codigoPrime)!,
        cpfs: c.cpf ? reservas((t) => a.cpf(c.cpf, t)!) : [],
      });
    }
  }
  for (const arquivo of arquivos.abastecimentos) {
    for (const x of juntar(arquivo, importarAbastecimentosPrime(arquivo.json))) {
      carga.abastecimentos.push({
        ...anonimizarAbastecimento(a, x),
        arquivo: arquivo.nome,
        chaveVeiculo: a.identificador('veiculo', x.placa),
        placas: reservas((t) => a.placa(x.placa, t)),
        chaveCondutor: chavePessoa(a, opcoes.codigoEmpresa, x.condutor.cpf, x.condutor.registro),
        cpfsCondutor: x.condutor.cpf ? reservas((t) => a.cpf(x.condutor.cpf, t)!) : [],
      });
    }
  }
  for (const arquivo of arquivos.precosRede) {
    const r = importarPrecosRedePrime(arquivo.json);
    const linhas = juntar(arquivo, r);
    carga.precos.push({
      arquivo: arquivo.nome,
      coletadoEm: r.coletadoEm ?? dataDaPasta(arquivo.nome) ?? opcoes.coletadoEmPadrao,
      linhas,
    });
  }
  return carga;
}

/** precos_rede/2026-11-28/0515/precos_rede.json → 2026-11-28 (meio-dia UTC). */
export function dataDaPasta(nome: string): Date | null {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(nome);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)) : null;
}
