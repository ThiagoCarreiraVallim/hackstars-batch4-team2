// Prepara a carga do Prime: lê (zod, R7), PSEUDONIMIZA na hora e devolve só dado fictício +
// identificadores HMAC. Antes de montar a carga, uma varredura procura os valores pessoais
// originais (nome, documento, placa...) nos textos livres que vão para o banco (prefixo,
// unidade, centro de custo, cargo, motivo do bloqueio) e troca o campo achado por null. Nada do
// dado pessoal original sai desta função: o que vai para o banco, para os erros e para o log é o
// resultado daqui. Sem I/O (a chave entra como parâmetro).
import { formasDaPlaca, placaMercosul } from '@frota/domain';
import {
  anonimizarAbastecimento,
  anonimizarCondutor,
  anonimizarVeiculo,
  cartoesDoExport,
  criarAnonimizador,
  criarVarredura,
  importarAbastecimentosPrime,
  importarCondutoresPrime,
  importarPrecosRedePrime,
  importarVeiculosPrime,
  valoresPessoaisPrime,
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
/** Rótulo do bloqueio `outro` quando o texto do Prime foi descartado pela varredura. */
export const ROTULO_BLOQUEIO_DESCARTADO = 'Bloqueio do Prime sem classificação';

export type TipoChaveVeiculo = 'placa' | 'chassi' | 'renavam';
export interface ChaveVeiculo {
  chave: string;
  tipo: TipoChaveVeiculo;
}

export interface VeiculoCarga extends VeiculoPrime {
  /** HMAC da placa original no formato Mercosul (a mesma para AAA9999 e AAA9A99). */
  chave: string;
  /** Todas as chaves do veículo, em ordem de preferência: placas, chassi, RENAVAM. */
  chaves: ChaveVeiculo[];
  /** placa (fictícia) + reservas, em ordem de preferência. */
  placas: string[];
}

export interface CondutorCarga extends CondutorPrime {
  chave: string;
  /** cpf (fictício) + reservas; vazio se a pessoa não tem CPF. */
  cpfs: string[];
}

export interface AbastecimentoCarga extends Omit<AbastecimentoPrime, 'produto'> {
  /** null = o texto do produto foi descartado pela varredura. */
  produto: string | null;
  arquivo: string;
  chaveVeiculo: string;
  chavesVeiculo: ChaveVeiculo[];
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
  /** Campos de texto descartados pela varredura, por coluna do Prime (só contagem). */
  limpos: Record<string, number>;
  /** Transações repetidas entre arquivos (fica a do arquivo mais novo). */
  duplicadas: number;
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

/**
 * Chaves do veículo: a placa no formato Mercosul (principal), a outra forma da placa (cargas
 * antigas gravaram a placa como veio), o chassi e o RENAVAM. Assim a troca de placa
 * AAA9999 → AAA9A99, ou uma placa nova com o mesmo chassi, acha o mesmo veículo.
 */
export function chavesDoVeiculo(
  a: Anonimizador,
  placa: string,
  chassi: string | null,
  renavam: string | null,
): ChaveVeiculo[] {
  const vistas = new Set<string>();
  const saida: ChaveVeiculo[] = [];
  const add = (chave: string, tipo: TipoChaveVeiculo) => {
    if (vistas.has(chave)) return;
    vistas.add(chave);
    saida.push({ chave, tipo });
  };
  add(a.identificador('veiculo', placaMercosul(placa)), 'placa');
  for (const forma of formasDaPlaca(placa)) add(a.identificador('veiculo', forma), 'placa');
  if (chassi && /^[A-Z0-9]{11,17}$/i.test(chassi)) add(a.identificador('chassi', chassi), 'chassi');
  if (renavam && /^\d{9,11}$/.test(renavam)) add(a.identificador('renavam', renavam), 'renavam');
  return saida;
}

const reservas = (gerar: (t: number) => string) =>
  Array.from({ length: ALTERNATIVAS }, (_, t) => gerar(t));

interface Lido<T> {
  arquivo: ArquivoPrime;
  indice: number;
  validos: T[];
}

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
    avisos: (arquivos.ignorados ?? []).map((i) => ({
      linha: 0,
      mensagem: `${i.nome}: ${i.motivo}`,
    })),
    limpos: {},
    duplicadas: 0,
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

  // 1. ler e validar tudo (o original ainda está em memória, só aqui)
  const veiculos = arquivos.veiculos
    ? juntar(arquivos.veiculos, importarVeiculosPrime(arquivos.veiculos.json))
    : [];
  const condutores = arquivos.condutores
    ? juntar(arquivos.condutores, importarCondutoresPrime(arquivos.condutores.json))
    : [];
  const lidos: Lido<AbastecimentoPrime>[] = arquivos.abastecimentos.map((arquivo, indice) => ({
    arquivo,
    indice,
    validos: juntar(arquivo, importarAbastecimentosPrime(arquivo.json)),
  }));
  const abastecimentos = semRepetidas(lidos, carga);

  // 2. varredura: valores pessoais originais procurados nos textos livres
  const varredura = criarVarredura(
    valoresPessoaisPrime({
      veiculos,
      condutores,
      abastecimentos: abastecimentos.map((x) => x.x),
      cartoes: [arquivos.veiculos, ...arquivos.abastecimentos].flatMap((f) =>
        f ? cartoesDoExport(f.json) : [],
      ),
    }),
  );
  const limpar = (
    valor: string | null,
    coluna: string,
    arquivo: string,
    linha: number,
  ): string | null => {
    if (!valor || !varredura.contem(valor)) return valor;
    carga.limpos[coluna] = (carga.limpos[coluna] ?? 0) + 1;
    carga.avisos.push({
      linha,
      mensagem: `${arquivo}: ${coluna} continha dado pessoal: gravado sem ele`,
    });
    return null;
  };

  // 3. pseudonimizar e limpar
  if (arquivos.veiculos) {
    const nome = arquivos.veiculos.nome;
    for (const v of veiculos) {
      const l = (valor: string | null, coluna: string) => limpar(valor, coluna, nome, v.linha);
      const dadosPrime = Object.fromEntries(
        Object.entries(v.dadosPrime).map(([k, x]) => [k, typeof x === 'string' ? l(x, k) : x]),
      );
      carga.veiculos.push({
        ...anonimizarVeiculo(a, v),
        marca: l(v.marca, 'ma_veiculo'),
        modelo: l(v.modelo, 'mo_veiculo'),
        tipoPrime: l(v.tipoPrime, 'tipo_veiculo'),
        prefixo: l(v.prefixo, 'prefixo_veiculo'),
        unidade: l(v.unidade, 'unidade'),
        subunidade: l(v.subunidade, 'subunidade'),
        dadosPrime,
        chave: a.identificador('veiculo', placaMercosul(v.placa)),
        chaves: chavesDoVeiculo(a, v.placa, v.chassi, v.renavam),
        placas: reservas((t) => a.placa(v.placa, t)),
      });
    }
  }
  if (arquivos.condutores) {
    const nome = arquivos.condutores.nome;
    for (const c of condutores) {
      const l = (valor: string | null, coluna: string) => limpar(valor, coluna, nome, c.linha);
      carga.condutores.push({
        ...anonimizarCondutor(a, c),
        cargo: l(c.cargo, 'cargo'),
        cnhCategoria: l(c.cnhCategoria, 'cat_condutor'),
        unidade: l(c.unidade, 'nm_unidade'),
        subunidade: l(c.subunidade, 'nm_subunidade'),
        chave: chavePessoa(a, opcoes.codigoEmpresa, c.cpf, c.codigoPrime)!,
        cpfs: c.cpf ? reservas((t) => a.cpf(c.cpf, t)!) : [],
      });
    }
  }
  for (const { arquivo, x } of abastecimentos) {
    const l = (valor: string | null, coluna: string) =>
      limpar(valor, coluna, arquivo.nome, x.linha);
    const p = anonimizarAbastecimento(a, x);
    // texto que o Prime classifica (`media_km`, `venda_cancelada`...) é mensagem do sistema;
    // só o que não casou com nenhum padrão pode ter sido digitado pelo cliente
    const parametroBloqueio =
      x.bloqueio && x.bloqueio.codigo !== 'outro'
        ? x.parametroBloqueio
        : l(x.parametroBloqueio, 'ParametroBloqueio');
    const bloqueio =
      x.bloqueio?.codigo === 'outro' && parametroBloqueio === null
        ? { codigo: 'outro' as const, rotulo: ROTULO_BLOQUEIO_DESCARTADO }
        : x.bloqueio;
    carga.abastecimentos.push({
      ...p,
      veiculo: {
        ...p.veiculo,
        marca: l(x.veiculo.marca, 'marca'),
        modelo: l(x.veiculo.modelo, 'modelo'),
        centroCusto: l(x.veiculo.centroCusto, 'centroDeCustoVeiculo'),
        prefixo: l(x.veiculo.prefixo, 'prefixo'),
      },
      condutor: { ...p.condutor, centroCusto: l(x.condutor.centroCusto, 'centroDeCustoCondutor') },
      produto: l(x.produto, 'combustivel'),
      tipoVenda: l(x.tipoVenda, 'TipoVenda'),
      parametroBloqueio,
      bloqueio,
      arquivo: arquivo.nome,
      chaveVeiculo: a.identificador('veiculo', placaMercosul(x.placa)),
      chavesVeiculo: chavesDoVeiculo(a, x.placa, x.veiculo.chassi, x.veiculo.renavam),
      placas: reservas((t) => a.placa(x.placa, t)),
      chaveCondutor: chavePessoa(a, opcoes.codigoEmpresa, x.condutor.cpf, x.condutor.registro),
      cpfsCondutor: x.condutor.cpf ? reservas((t) => a.cpf(x.condutor.cpf, t)!) : [],
    });
  }
  // postos e preços: dado de empresa (rede do Prime), fora da varredura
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

/**
 * A mesma transação (codAbastecimento) em dois arquivos: fica a do arquivo mais novo (mtime;
 * empate = o que vem depois na ordem de nome). Sem isso o upsert em lote falha com
 * "ON CONFLICT DO UPDATE command cannot affect row a second time".
 */
function semRepetidas(
  lidos: Lido<AbastecimentoPrime>[],
  carga: CargaPrime,
): { arquivo: ArquivoPrime; x: AbastecimentoPrime }[] {
  const peso = (l: Lido<unknown>) => [l.arquivo.modificadoEm?.getTime() ?? 0, l.indice] as const;
  const maisNovo = (p: Lido<unknown>, q: Lido<unknown>) => {
    const [mp, ip] = peso(p);
    const [mq, iq] = peso(q);
    return mp !== mq ? mp > mq : ip > iq;
  };
  const vencedor = new Map<string, Lido<AbastecimentoPrime>>();
  for (const l of lidos) {
    for (const x of l.validos) {
      const atual = vencedor.get(x.codigoPrime);
      if (!atual || maisNovo(l, atual)) vencedor.set(x.codigoPrime, l);
    }
  }
  const perdidas = new Map<string, { vencedor: string; n: number }>();
  const saida: { arquivo: ArquivoPrime; x: AbastecimentoPrime }[] = [];
  for (const l of lidos) {
    for (const x of l.validos) {
      const v = vencedor.get(x.codigoPrime)!;
      if (v === l) {
        saida.push({ arquivo: l.arquivo, x });
        continue;
      }
      carga.duplicadas++;
      const k = `${l.arquivo.nome}\u0000${v.arquivo.nome}`;
      const p = perdidas.get(k) ?? { vencedor: v.arquivo.nome, n: 0 };
      p.n++;
      perdidas.set(k, p);
    }
  }
  for (const [k, p] of perdidas) {
    carga.avisos.push({
      linha: 0,
      mensagem:
        `${k.split('\u0000')[0]}: ${p.n} transações repetidas em ${p.vencedor}; ` +
        'ficou a do arquivo mais novo',
    });
  }
  return saida;
}

/** precos_rede/2026-11-28/0515/precos_rede.json → 2026-11-28 (meio-dia UTC). */
export function dataDaPasta(nome: string): Date | null {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(nome);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12)) : null;
}
