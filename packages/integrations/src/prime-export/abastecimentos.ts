// Relatório de abastecimentos do Prime (`json/abastecimentos_AAAA-MM-DD_AAAA-MM-DD.json`, um
// por mês; aba "Abastecimentos" do .xlsx). Cada linha é uma transação, aprovada (OK) ou
// bloqueada (BLOQUEADA + ParametroBloqueio). Traz o posto (empresa, dado público), o veículo
// e o condutor (dado pessoal: passa por anonimizarAbastecimento antes de gravar).
import {
  ABASTECIMENTO_STATUS,
  BLOQUEIOS_PRIME,
  COMBUSTIVEIS,
  PLACA_REGEX,
  classificarBloqueioPrime,
} from '@frota/domain';
import { z } from 'zod';
import {
  anoPrime,
  cartaoFinalPrime,
  cnhPrime,
  combustivelDoProduto,
  cpfPrime,
  dataHoraPrime,
  digitosPrime,
  extrairLinhas,
  inteiroPrime,
  leitor,
  numeroPrime,
  placaPrime,
  resultadoVazio,
  statusAbastecimentoPrime,
  textoPrime,
  type ResultadoPrime,
} from './normalizar';

const postoSchema = z.object({
  cnpj: z.string().regex(/^\d{14}$/),
  nome: z.string().min(1),
  razaoSocial: z.string().nullable(),
  endereco: z.string().nullable(),
  bairro: z.string().nullable(),
  cidade: z.string().nullable(),
  uf: z.string().length(2).nullable(),
  latitude: z.number().min(-90).max(90).nullable(),
  longitude: z.number().min(-180).max(180).nullable(),
});
export type PostoPrime = z.output<typeof postoSchema>;

const abastecimentoPrimeSchema = z.object({
  linha: z.number().int().nonnegative(),
  codigoPrime: z.string().min(1),
  ocorridoEm: z.date(),
  placa: z.string().regex(PLACA_REGEX),
  veiculo: z.object({
    marca: z.string().nullable(),
    modelo: z.string().nullable(),
    ano: z.number().int().nullable(),
    chassi: z.string().nullable(),
    renavam: z.string().nullable(),
    capacidadeTanqueL: z.number().positive().nullable(),
    centroCusto: z.string().nullable(),
    prefixo: z.string().nullable(),
  }),
  condutor: z.object({
    registro: z.number().int().nonnegative().nullable(),
    nome: z.string().nullable(),
    cpf: z
      .string()
      .regex(/^\d{11}$/)
      .nullable(),
    cnh: z
      .string()
      .regex(/^\d{11}$/)
      .nullable(),
    centroCusto: z.string().nullable(),
  }),
  postoNome: z.string().min(1),
  cidade: z.string().nullable(),
  posto: postoSchema.nullable(),
  km: z.number().int().positive().nullable(),
  kmAnterior: z.number().int().positive().nullable(),
  produto: z.string().min(1),
  combustivel: z.enum(COMBUSTIVEIS),
  litros: z.number().nonnegative(),
  valor: z.number().nonnegative(),
  precoLitro: z.number().nonnegative().nullable(),
  cartaoFinal: z
    .string()
    .regex(/^\d{4}$/)
    .nullable(),
  status: z.enum(ABASTECIMENTO_STATUS),
  statusPrime: z.string(),
  bloqueio: z.object({ codigo: z.enum(BLOQUEIOS_PRIME), rotulo: z.string() }).nullable(),
  /** Texto exato do Prime (cortado em ~25 caracteres). */
  parametroBloqueio: z.string().nullable(),
  tipoVenda: z.string().nullable(),
  kmPorLitro: z.number().nonnegative().nullable(),
  kmRodado: z.number().nullable(),
  emissaoCo2Kg: z.number().nonnegative().nullable(),
});
export type AbastecimentoPrime = z.output<typeof abastecimentoPrimeSchema>;

const coordenada = (v: unknown) => {
  const n = numeroPrime(v);
  return n === undefined || n === null || n === 0 ? null : n;
};
const positivo = (n: number | null | undefined) => (n && n > 0 ? n : null);

/** Limites das colunas do banco: numeric(10,2), numeric(10,3) e integer. */
export const LIMITES_ABASTECIMENTO = {
  numeric10x2: 99_999_999.99,
  numeric10x3: 9_999_999.999,
  inteiro: 2_147_483_647,
} as const;

function lerPosto(col: (c: string) => unknown, avisar: (m: string) => void): PostoPrime | null {
  const cnpj = digitosPrime(col('CNPJ'));
  if (!cnpj || cnpj.length !== 14) {
    avisar('CNPJ do posto ausente ou inválido: posto não cadastrado');
    return null;
  }
  const uf = textoPrime(col('estado'))?.toUpperCase() ?? null;
  const ok = postoSchema.safeParse({
    cnpj,
    nome: textoPrime(col('posto')) ?? textoPrime(col('posto_razao')),
    razaoSocial: textoPrime(col('posto_razao')),
    endereco: textoPrime(col('endereco')),
    bairro: textoPrime(col('Bairro')),
    cidade: textoPrime(col('Cidade')) ?? textoPrime(col('nome_cidade')),
    uf: uf && uf.length === 2 ? uf : null,
    latitude: coordenada(col('latitude')),
    longitude: coordenada(col('longitude')),
  });
  if (!ok.success) {
    avisar('dados do posto inválidos: posto não cadastrado');
    return null;
  }
  return ok.data;
}

export function importarAbastecimentosPrime(json: unknown): ResultadoPrime<AbastecimentoPrime> {
  const r = resultadoVazio<AbastecimentoPrime>();
  const linhas = extrairLinhas(json, 'codAbastecimento');
  if (linhas === null) {
    r.erros.push({ linha: 0, mensagens: ['formato do arquivo de abastecimentos não reconhecido'] });
    return r;
  }
  const codigos = new Map<string, number>();

  for (const { linha, dados } of linhas) {
    r.totalLinhas++;
    const col = leitor(dados);
    const msgs: string[] = [];
    const avisar = (mensagem: string) => r.avisos.push({ linha, mensagem });

    const codigo = textoPrime(col('codAbastecimento'));
    if (!codigo) msgs.push('codAbastecimento vazio');
    else if (codigos.has(codigo))
      msgs.push(`codAbastecimento repetido (já na linha ${codigos.get(codigo)})`);

    const data = textoPrime(col('data'));
    const hora = textoPrime(col('hora'));
    const ocorridoEm = data ? dataHoraPrime(hora ? `${data} ${hora}` : data) : undefined;
    if (!ocorridoEm) msgs.push('data/hora inválida');

    const placa = placaPrime(col('placa'));
    if (!placa) msgs.push('placa inválida');

    const produto = textoPrime(col('combustivel')) ?? textoPrime(col('nomeServico'));
    const combustivel = combustivelDoProduto(produto);
    if (!combustivel) msgs.push('combustivel (produto) sem combustível conhecido');

    const statusPrime = textoPrime(col('status'));
    const status = statusAbastecimentoPrime(statusPrime);
    if (!status) msgs.push('status desconhecido');

    const litros = numeroPrime(col('quantidadeLitros'));
    if (litros === undefined || litros === null || litros < 0)
      msgs.push('quantidadeLitros inválida');
    const valor = numeroPrime(col('valor'));
    if (valor === undefined || valor === null || valor < 0) msgs.push('valor inválido');

    const km = inteiroPrime(col('kmAtual'));
    if (km === undefined) avisar('kmAtual ilegível: gravado sem km');
    const kmAnterior = inteiroPrime(col('kmAnterior'));
    if (litros && litros > LIMITES_ABASTECIMENTO.numeric10x2)
      msgs.push('quantidadeLitros fora do limite');
    if (valor && valor > LIMITES_ABASTECIMENTO.numeric10x2 * 100) msgs.push('valor fora do limite');

    if (msgs.length > 0) {
      r.erros.push({ linha, mensagens: msgs });
      continue;
    }

    const parametroBloqueio = textoPrime(col('ParametroBloqueio'));
    const bloqueio = classificarBloqueioPrime(parametroBloqueio);
    if (bloqueio?.codigo === 'outro')
      avisar('ParametroBloqueio sem classificação: gravado como outro');
    if (status === 'recusado' && !bloqueio) avisar('transação bloqueada sem ParametroBloqueio');

    /** Valor acima do que a coluna aceita vira null com aviso (não derruba a carga). */
    const limitado = (n: number | null | undefined, max: number, campo: string) => {
      if (n === null || n === undefined) return null;
      if (Math.abs(n) <= max) return n;
      avisar(`${campo} fora do limite: gravado sem ele`);
      return null;
    };
    const { numeric10x2, numeric10x3, inteiro } = LIMITES_ABASTECIMENTO;

    const registro = inteiroPrime(col('registroCondutor'));
    const renavam = digitosPrime(col('renavam'));
    const precoLitro = numeroPrime(col('valorLitro'));
    const candidato = {
      linha,
      codigoPrime: codigo,
      ocorridoEm,
      placa,
      veiculo: {
        marca: textoPrime(col('marca')),
        modelo: textoPrime(col('modelo')),
        ano: anoPrime(col('ano_veiculo')) ?? null,
        chassi: textoPrime(col('chassi'))?.toUpperCase() ?? null,
        renavam: renavam && /^\d{9,11}$/.test(renavam) ? renavam : null,
        capacidadeTanqueL: limitado(
          positivo(numeroPrime(col('capacidade_tanque'))),
          numeric10x2,
          'capacidade_tanque',
        ),
        centroCusto: textoPrime(col('centroDeCustoVeiculo')),
        prefixo: textoPrime(col('prefixo')),
      },
      condutor: {
        registro: registro ?? null,
        nome: textoPrime(col('condutor')),
        cpf: cpfPrime(col('cpfcondutor')) ?? null,
        cnh: cnhPrime(col('cnhcondutor')) ?? null,
        centroCusto: textoPrime(col('centroDeCustoCondutor')),
      },
      postoNome:
        textoPrime(col('posto')) ?? textoPrime(col('posto_razao')) ?? 'Posto não informado',
      cidade: textoPrime(col('Cidade')) ?? textoPrime(col('nome_cidade')),
      posto: lerPosto(col, avisar),
      km: limitado(positivo(km), inteiro, 'kmAtual'),
      kmAnterior: limitado(positivo(kmAnterior), inteiro, 'kmAnterior'),
      produto,
      combustivel,
      litros,
      valor,
      precoLitro: limitado(precoLitro, numeric10x3, 'valorLitro'),
      cartaoFinal: cartaoFinalPrime(col('numeroCartao')),
      status,
      statusPrime,
      bloqueio,
      parametroBloqueio,
      tipoVenda: textoPrime(col('TipoVenda')),
      kmPorLitro: limitado(numeroPrime(col('KmHoraPorLitro')), numeric10x2, 'KmHoraPorLitro'),
      kmRodado: numeroPrime(col('KmHoraRodado')) ?? null,
      emissaoCo2Kg: limitado(numeroPrime(col('EmissaoCO2')), numeric10x2, 'EmissaoCO2'),
    };
    const ok = abastecimentoPrimeSchema.safeParse(candidato);
    if (!ok.success) {
      r.erros.push({
        linha,
        mensagens: ok.error.issues.map((i) => `${i.path.join('.')} inválido`),
      });
      continue;
    }
    codigos.set(ok.data.codigoPrime, linha);
    r.validos.push(ok.data);
  }
  return r;
}
