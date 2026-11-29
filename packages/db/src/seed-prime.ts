// Deixa o seed SIMULADO com o formato dos dados reais do Prime (docs/DADOS-REAIS.md):
// unidade e subunidade no padrão "SIN01" / "SIN01 - SERVICOS", código do Prime em veículo e
// condutor, vínculo (próprio/locado), saldo do cartão, postos com CNPJ fictício, preços da rede
// e transações bloqueadas com o texto cortado do ParametroBloqueio. Roda depois do seed base,
// sem faker (não mexe na sequência dos IDs antigos). Tudo `simulado = true`.
import { classificarBloqueioPrime, completarCnpj, type DepartamentoCodigo } from '@frota/domain';
import type { DadosSeed } from './seed';
import type { postos, precosPostos } from './schema';

/**
 * Faixa de codigo_prime reservada ao seed simulado (o Prime real usa códigos pequenos). O
 * importar:prime só casa por código registros com origem_dado = 'prime_anonimizado', e o seed
 * fica longe dos códigos reais: rodar seed, carga e seed de novo não mistura nem falha.
 */
export const CODIGO_PRIME_SEED = { veiculos: 9_000_000, condutores: 9_500_000 } as const;

const id = (prefixo: string, n: number) =>
  `${prefixo.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;

const PREPOSICOES = new Set(['do', 'da', 'dos', 'das', 'de']);
/** "Lucas do Rio Verde" → LRV, "Sinop" → SIN (sem acento). */
export function siglaCidade(cidade: string): string {
  const palavras = cidade
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/\s+/)
    .filter((p) => !PREPOSICOES.has(p.toLowerCase()));
  const sigla = palavras.length > 1 ? palavras.map((p) => p[0]).join('') : palavras[0]!.slice(0, 3);
  return sigla.toUpperCase();
}

const DEPTO_PRIME: Partial<Record<DepartamentoCodigo, string>> = {
  servicos: 'SERVICOS',
  comercial: 'COMERCIAL',
  pecas: 'PECAS',
  administrativo: 'CORPORATIVO',
};
const CARGOS = ['MECANICO', 'CONSULTOR DE VENDAS', 'VENDEDOR EXTERNO', 'AUX.MECANICO', null];
const TIPO_PRIME = {
  carro: 'PASSEIO',
  caminhonete: 'UTILITARIO',
  caminhao: 'PESADO',
  moto: 'MOTO',
};

/** Postos fictícios (CNPJ com dígito válido, série 99 que não usamos para nada real). */
export const POSTOS_SEED: [nome: string, cidade: string][] = [
  ['Posto Trevo', 'Sinop'],
  ['Auto Posto Sinop Norte', 'Sinop'],
  ['Posto Ipiranga BR-163', 'Sorriso'],
  ['Posto Sorriso Centro', 'Sorriso'],
  ['Auto Posto Rio Verde', 'Lucas do Rio Verde'],
  ['Posto Mutum', 'Nova Mutum'],
  ['Posto Floresta', 'Alta Floresta'],
  ['Posto Cuiabá Sul', 'Cuiabá'],
];
const PRECOS_BASE = { gasolina: 6.39, etanol: 4.59, diesel_s10: 6.19 } as const;

/** Um bloqueio de cada tipo, com o texto do Prime como ele chega (cortado). */
const BLOQUEIOS_SEED = [
  'Media/Km Veiculo em Restr',
  'Condutor nao autorizado p',
  'Combustivel nao autorizad',
  'Venda Cancelada',
  'Capacidade do tanque exce',
];

export function aplicarFormatoPrime(dados: DadosSeed, referencia: Date): void {
  const amazonia = dados.empresas[0]!.id!;
  const deptoPorId = new Map(
    dados.departamentos.map((d) => [d.id!, d.codigo as DepartamentoCodigo]),
  );

  // unidades e subunidades no padrão do Prime
  const subPorChave = new Map<string, string>();
  let nSub = 0;
  for (const f of dados.filiais) {
    f.unidadePrime = `${siglaCidade(f.cidade)}01`;
    f.origemDado = 'simulado';
  }
  const filialPorId = new Map(dados.filiais.map((f) => [f.id!, f]));
  const subunidade = (filialId: string, depto: DepartamentoCodigo | null | undefined) => {
    const filial = filialPorId.get(filialId)!;
    const nome = `${filial.unidadePrime} - ${DEPTO_PRIME[depto ?? 'servicos'] ?? 'SERVICOS'}`;
    let sid = subPorChave.get(nome);
    if (!sid) {
      sid = id('c9a', ++nSub);
      subPorChave.set(nome, sid);
      dados.subunidades.push({
        id: sid,
        tipo: 'centro_custo',
        codigo: `sim:${nome.toLowerCase().replace(/\s+/g, '')}`,
        nome,
        filialId,
        origemDado: 'simulado',
        simulado: true,
      });
    }
    return sid;
  };
  for (const s of dados.subunidades) s.origemDado = 'simulado';

  dados.veiculos.forEach((v, i) => {
    const contrato = dados.contratos.find((c) => c.veiculoId === v.id)?.tipo;
    v.codigoPrime = CODIGO_PRIME_SEED.veiculos + i + 1;
    v.centroCustoId = subunidade(v.filialId, deptoPorId.get(v.departamentoId ?? ''));
    v.vinculoPrime = !contrato ? null : contrato === 'proprio' ? 'proprio' : 'locado';
    v.tipoPrime = v.tipo ? TIPO_PRIME[v.tipo] : null;
    v.prefixo = i % 4 === 0 ? 'FROTA LEVE' : null;
    v.saldoContratado = i % 3 === 0 ? 800 : null;
    v.saldoRestante = i % 3 === 0 ? 120 + (i % 7) * 37.5 : null;
    v.primeAtualizadoEm = referencia;
    v.origemDado = 'simulado';
  });
  dados.condutores.forEach((c, i) => {
    c.codigoPrime = CODIGO_PRIME_SEED.condutores + i;
    c.empresaId = amazonia;
    c.cargo = CARGOS[i % CARGOS.length]!;
    c.cnhCategoria = i % 5 === 0 ? 'AB' : 'B';
    c.origemDado = 'simulado';
  });

  // postos e preços da rede
  dados.postos = POSTOS_SEED.map(([nome, cidade], i) => ({
    id: id('c9b', i + 1),
    cnpj: completarCnpj(`99${String(800_000 + i).padStart(6, '0')}0001`),
    nome,
    razaoSocial: `${nome.toUpperCase()} COMBUSTIVEIS LTDA (SIMULADO)`,
    endereco: `Av. Simulada, ${100 + i * 10}`,
    bairro: 'Centro',
    cidade,
    uf: 'MT',
    telefone: '(66) 3500-0000',
    horarioFuncionamento: i % 2 ? '06:00 às 22:00' : '24 horas',
    situacaoRede: 'ATIVO',
    origemDado: 'simulado',
    simulado: true,
  })) satisfies (typeof postos.$inferInsert)[];
  const postoPorNome = new Map(dados.postos.map((p) => [p.nome, p]));
  let nPreco = 0;
  dados.precosPostos = dados.postos.flatMap((p, i) =>
    Object.entries(PRECOS_BASE).map(([produto, base]) => ({
      id: id('c9c', ++nPreco),
      postoId: p.id!,
      produto: produto as keyof typeof PRECOS_BASE,
      preco: Math.round((base + (i % 4) * 0.04) * 1000) / 1000,
      atualizadoEm: new Date(referencia.getTime() - (i + 1) * 3_600_000),
      coletadoEm: referencia,
      origemDado: 'simulado' as const,
      simulado: true,
    })),
  ) satisfies (typeof precosPostos.$inferInsert)[];

  // abastecimentos do cenário ganham os campos do Prime
  const anteriores = new Map<string, number>();
  for (const a of [...dados.abastecimentos].sort((x, y) => +x.ocorridoEm - +y.ocorridoEm)) {
    const posto = postoPorNome.get(a.posto);
    a.postoId = posto?.id ?? null;
    a.precoLitro = Math.round((a.valor / a.litros) * 1000) / 1000;
    a.kmAnterior = anteriores.get(a.veiculoId) ?? null;
    if (a.km) anteriores.set(a.veiculoId, a.km);
    a.produtoPrime = a.combustivel === 'diesel' ? 'DIESEL S10' : a.combustivel.toUpperCase();
    a.tipoVendaPrime = a.status === 'recusado' ? 'ERRO 6565' : 'TEF';
    a.emissaoCo2Kg = Math.round(a.litros * 2.3 * 100) / 100;
    a.origemDado = 'simulado';
  }

  // um bloqueio de cada tipo do Prime em veículos da frota gerada
  const frota = dados.veiculos.filter((v) => v.condutorId && v.situacao === 'ativo').slice(0, 5);
  BLOQUEIOS_SEED.forEach((parametro, i) => {
    const v = frota[i]!;
    const bloqueio = classificarBloqueioPrime(parametro)!;
    const posto = dados.postos[i % dados.postos.length]!;
    const combustivel = v.combustivel === 'diesel' ? 'diesel' : 'gasolina';
    const litros = 30 + i * 4;
    dados.abastecimentos.push({
      id: id('c8', i + 1),
      veiculoId: v.id!,
      condutorId: v.condutorId ?? null,
      ocorridoEm: new Date(referencia.getTime() + (i + 2) * 86_400_000),
      posto: posto.nome,
      postoId: posto.id!,
      cidade: posto.cidade ?? null,
      litros,
      valor: Math.round(litros * 6.29 * 100) / 100,
      precoLitro: 6.29,
      km: v.kmAtual ?? null,
      combustivel,
      produtoPrime: combustivel === 'diesel' ? 'DIESEL S10' : 'GASOLINA',
      status: 'recusado',
      motivoRecusa: bloqueio.rotulo,
      codigoBloqueio: bloqueio.codigo,
      mensagemPrime: parametro,
      tipoVendaPrime: i === 3 ? 'CANCELADO' : 'ERRO 6565',
      cartaoFinal: v.cartaoFinal ?? null,
      transacaoPrimeId: `SIM-B${String(i + 1).padStart(5, '0')}`,
      origem: 'prime',
      origemDado: 'simulado',
      simulado: true,
    });
  });
}
