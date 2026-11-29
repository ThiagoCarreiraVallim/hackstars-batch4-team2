// Dados SIMULADOS (simulado = true) para demo e desenvolvimento: 20 filiais em MT,
// 130 veículos (próprios + Localiza + Transamérica), condutores e contratos.
// Determinístico: mesma semente → mesmos dados (IDs inclusive), então o seed é idempotente.
import { fakerPT_BR } from '@faker-js/faker';
import { cidadeDaUnidade, normalizarTelefoneE164 } from '@frota/domain';
import type {
  abastecimentos,
  checklistBlocos,
  checklistFotosExigidas,
  checklistItens,
  checklistModelos,
  checklists,
  chamados,
  condutores,
  contratos,
  departamentos,
  empresas,
  filiais,
  multas,
  orcamentos,
  postos,
  precosPostos,
  regrasAbastecimento,
  revisoesProgramadas,
  subunidades,
  tanquesModelo,
  telefonesPessoa,
  veiculos,
} from './schema';
import { anexarCenario, gerarCenarioDemo } from './seed-cenario';
import { gerarChecklistPadrao } from './seed-checklist';
import { aplicarFormatoPrime } from './seed-prime';

export const SEMENTE_PADRAO = 20_260_401;
/** Data de referência fixa para o seed não depender do relógio. */
export const DATA_REFERENCIA = new Date('2026-11-01T12:00:00-04:00');

/** Cidade da unidade AMAZ pelo mesmo mapa da carga do Prime (`CIDADES_UNIDADES`). */
const amaz = (codigo: string, veiculos: number) => ({
  cidade: cidadeDaUnidade(codigo)!.cidade,
  veiculos,
});

/** Filiais: as 9 unidades AMAZ da Amazônia Máquinas e outras cidades de MT, 20 no total. */
export const FILIAIS_SEED: { cidade: string; veiculos: number }[] = [
  amaz('AMAZ04', 14),
  amaz('AMAZ03', 12),
  amaz('AMAZ01', 11),
  amaz('AMAZ02', 9),
  amaz('AMAZ13', 6),
  amaz('AMAZ06', 7),
  amaz('AMAZ05', 5),
  amaz('AMAZ14', 4),
  { cidade: 'Cuiabá', veiculos: 10 },
  { cidade: 'Rondonópolis', veiculos: 8 },
  { cidade: 'Primavera do Leste', veiculos: 7 },
  { cidade: 'Campo Verde', veiculos: 5 },
  { cidade: 'Tangará da Serra', veiculos: 5 },
  { cidade: 'Campo Novo do Parecis', veiculos: 5 },
  { cidade: 'Diamantino', veiculos: 4 },
  { cidade: 'Sapezal', veiculos: 4 },
  { cidade: 'Querência', veiculos: 4 },
  { cidade: 'Juína', veiculos: 4 },
  { cidade: 'Canarana', veiculos: 3 },
  amaz('AMAZ12', 3),
];

/** Mix de contratos (soma 130): ~45 % Localiza, ~20 % Transamérica, ~35 % próprios. */
export const MIX_CONTRATOS = { localiza: 58, transamerica: 26, proprio: 46 } as const;

const DEPARTAMENTOS_SEED = [
  { codigo: 'servicos', nome: 'Serviços', peso: 60 },
  { codigo: 'comercial', nome: 'Comercial', peso: 15 },
  { codigo: 'pecas', nome: 'Peças', peso: 15 },
  { codigo: 'administrativo', nome: 'Administrativo', peso: 10 },
] as const;

const MODELOS: Record<(typeof DEPARTAMENTOS_SEED)[number]['codigo'], [string, string][]> = {
  servicos: [
    ['Toyota', 'Hilux'],
    ['Chevrolet', 'S10'],
    ['Ford', 'Ranger'],
    ['Mitsubishi', 'L200 Triton'],
    ['Volkswagen', 'Amarok'],
    ['Fiat', 'Toro'],
  ],
  comercial: [
    ['Fiat', 'Toro'],
    ['Volkswagen', 'T-Cross'],
    ['Jeep', 'Compass'],
    ['Fiat', 'Strada'],
  ],
  pecas: [
    ['Fiat', 'Strada'],
    ['Volkswagen', 'Saveiro'],
    ['Fiat', 'Fiorino'],
    ['Renault', 'Oroch'],
  ],
  administrativo: [
    ['Fiat', 'Mobi'],
    ['Renault', 'Kwid'],
    ['Chevrolet', 'Onix'],
    ['Hyundai', 'HB20'],
  ],
};

type Faker = typeof fakerPT_BR;

/** CPF com dígitos verificadores válidos (apenas para dados simulados). */
export function gerarCpf(faker: Faker): string {
  let base: number[];
  do {
    base = Array.from({ length: 9 }, () => faker.number.int({ min: 0, max: 9 }));
  } while (base.every((d) => d === base[0]));
  const digito = (digits: number[]) => {
    const soma = digits.reduce((acc, d, i) => acc + d * (digits.length + 1 - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = digito(base);
  const d2 = digito([...base, d1]);
  return [...base, d1, d2].join('');
}

function gerarPlaca(faker: Faker, usadas: Set<string>): string {
  let placa: string;
  do {
    placa =
      faker.string.alpha({ length: 3, casing: 'upper' }) +
      faker.string.numeric(1) +
      faker.string.alpha({ length: 1, casing: 'upper' }) +
      faker.string.numeric(2);
  } while (usadas.has(placa));
  usadas.add(placa);
  return placa;
}

const MES_MS = 30 * 24 * 60 * 60 * 1000;
const deslocarMeses = (data: Date, meses: number) => new Date(data.getTime() + meses * MES_MS);

export interface DadosSeed {
  empresas: (typeof empresas.$inferInsert)[];
  subunidades: (typeof subunidades.$inferInsert)[];
  orcamentos: (typeof orcamentos.$inferInsert)[];
  filiais: (typeof filiais.$inferInsert)[];
  departamentos: (typeof departamentos.$inferInsert)[];
  condutores: (typeof condutores.$inferInsert)[];
  veiculos: (typeof veiculos.$inferInsert)[];
  contratos: (typeof contratos.$inferInsert)[];
  tanquesModelo: (typeof tanquesModelo.$inferInsert)[];
  regrasAbastecimento: (typeof regrasAbastecimento.$inferInsert)[];
  checklistModelos: (typeof checklistModelos.$inferInsert)[];
  checklistBlocos: (typeof checklistBlocos.$inferInsert)[];
  checklistItens: (typeof checklistItens.$inferInsert)[];
  checklistFotosExigidas: (typeof checklistFotosExigidas.$inferInsert)[];
  checklists: (typeof checklists.$inferInsert)[];
  abastecimentos: (typeof abastecimentos.$inferInsert)[];
  chamados: (typeof chamados.$inferInsert)[];
  multas: (typeof multas.$inferInsert)[];
  revisoesProgramadas: (typeof revisoesProgramadas.$inferInsert)[];
  /** Principal de cada pessoa (igual a condutores.telefone) + extras do cenário. */
  telefonesPessoa: (typeof telefonesPessoa.$inferInsert)[];
  /** Postos e preços da rede no formato do Prime (seed-prime.ts). */
  postos: (typeof postos.$inferInsert)[];
  precosPostos: (typeof precosPostos.$inferInsert)[];
}

export function gerarSeed(semente = SEMENTE_PADRAO): DadosSeed {
  const faker = fakerPT_BR;
  faker.seed(semente);
  const ref = DATA_REFERENCIA;

  const departamentosRows = DEPARTAMENTOS_SEED.map(({ codigo, nome }) => ({
    id: faker.string.uuid(),
    codigo,
    nome,
  }));

  const filiaisRows = FILIAIS_SEED.map(({ cidade }) => ({
    id: faker.string.uuid(),
    nome: `Amazônia Máquinas ${cidade}`,
    cidade,
    uf: 'MT',
    simulado: true,
  }));

  const tipos = faker.helpers.shuffle(
    Object.entries(MIX_CONTRATOS).flatMap(([tipo, n]) =>
      Array.from({ length: n }, () => tipo as keyof typeof MIX_CONTRATOS),
    ),
  );

  const placas = new Set<string>();
  const cpfs = new Set<string>();
  const dados: DadosSeed = {
    empresas: [],
    subunidades: [],
    orcamentos: [],
    filiais: filiaisRows,
    departamentos: departamentosRows,
    condutores: [],
    veiculos: [],
    contratos: [],
    tanquesModelo: [],
    regrasAbastecimento: [],
    checklistModelos: [],
    checklistBlocos: [],
    checklistItens: [],
    checklistFotosExigidas: [],
    checklists: [],
    abastecimentos: [],
    chamados: [],
    multas: [],
    revisoesProgramadas: [],
    telefonesPessoa: [],
    postos: [],
    precosPostos: [],
  };

  FILIAIS_SEED.forEach(({ veiculos: quantidade }, filialIndex) => {
    const filial = filiaisRows[filialIndex]!;
    for (let i = 0; i < quantidade; i++) {
      const tipo = tipos[dados.veiculos.length]!;
      const locado = tipo !== 'proprio';
      const dep = faker.helpers.weightedArrayElement(
        DEPARTAMENTOS_SEED.map((d) => ({ weight: d.peso, value: d })),
      );
      const [marca, modelo] = faker.helpers.arrayElement(MODELOS[dep.codigo]);

      let condutorId: string | null = null;
      if (faker.number.float() < 0.92) {
        let cpf: string;
        do cpf = gerarCpf(faker);
        while (cpfs.has(cpf));
        cpfs.add(cpf);
        condutorId = faker.string.uuid();
        dados.condutores.push({
          id: condutorId,
          nome: faker.person.fullName(),
          cpf,
          cnh: faker.string.numeric(11),
          cnhValidade: deslocarMeses(ref, faker.number.int({ min: -2, max: 60 })),
          filialId: filial.id,
          ativo: true,
          simulado: true,
        });
      }

      const veiculoId = faker.string.uuid();
      dados.veiculos.push({
        id: veiculoId,
        placa: gerarPlaca(faker, placas),
        marca,
        modelo,
        ano: locado
          ? faker.number.int({ min: 2022, max: 2026 })
          : faker.number.int({ min: 2016, max: 2025 }),
        filialId: filial.id,
        departamentoId: departamentosRows.find((d) => d.codigo === dep.codigo)!.id,
        condutorId,
        situacao: faker.helpers.weightedArrayElement([
          { weight: 90, value: 'ativo' as const },
          { weight: 7, value: 'manutencao' as const },
          { weight: 3, value: 'inativo' as const },
        ]),
        kmAtual: locado
          ? faker.number.int({ min: 5_000, max: 90_000 })
          : faker.number.int({ min: 40_000, max: 250_000 }),
        simulado: true,
      });

      const inicio = deslocarMeses(ref, -faker.number.int({ min: 1, max: locado ? 30 : 96 }));
      dados.contratos.push({
        id: faker.string.uuid(),
        veiculoId,
        tipo,
        inicio,
        fim: locado ? deslocarMeses(inicio, faker.helpers.arrayElement([24, 36])) : null,
        valorMensal: locado ? faker.finance.amount({ min: 3_000, max: 7_500, dec: 2 }) : null,
        franquiaKmMensal: locado ? faker.helpers.arrayElement([2_500, 3_000, 4_000, 5_000]) : null,
        franquiaPneus: tipo === 'localiza' ? faker.helpers.arrayElement([4, 8]) : null,
        simulado: true,
      });
    }
  });

  completarFrota(faker, dados);
  dados.tanquesModelo = TANQUES_MODELO.map(([marca, modelo, capacidadeL], i) => ({
    id: idFixo('7a', i + 1),
    marca,
    modelo,
    capacidadeL,
    simulado: true,
  }));
  dados.regrasAbastecimento = [REGRA_PADRAO];
  gerarOrcamento(faker, dados);
  Object.assign(dados, gerarChecklistPadrao());
  anexarCenario(dados, gerarCenarioDemo(dados));
  dados.telefonesPessoa.unshift(...telefonesPrincipais(dados));
  for (const v of dados.veiculos) {
    v.empresaId ??= dados.empresas[0]!.id!;
    v.uso ??= v.condutorId ? 'individual' : 'coletivo';
    v.tipo ??= MODELOS_CARRO.has(v.modelo) ? 'carro' : 'caminhonete';
  }
  aplicarFormatoPrime(dados, ref);
  return dados;
}

/** Telefone de cada cadastro vira o principal em E.164 (a migração 0003 faz o mesmo). */
function telefonesPrincipais(dados: DadosSeed): DadosSeed['telefonesPessoa'] {
  return dados.condutores.flatMap((c, i) => {
    const telefone = c.telefone ? normalizarTelefoneE164(c.telefone) : null;
    return telefone
      ? [{ id: idFixo('7e', i + 1), condutorId: c.id!, telefone, principal: true, simulado: true }]
      : [];
  });
}

/** UUID v4 fixo e legível para linhas de referência do seed (ex.: idFixo('7a', 1)). */
export function idFixo(prefixo: string, n: number): string {
  return `${prefixo.padEnd(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** Tanque por modelo (regra 2). Strada, Oroch, Uno e Polo vêm do cliente (28/11). */
export const TANQUES_MODELO: [marca: string, modelo: string, litros: number][] = [
  ['Toyota', 'Hilux', 80],
  ['Chevrolet', 'S10', 76],
  ['Ford', 'Ranger', 80],
  ['Mitsubishi', 'L200 Triton', 75],
  ['Volkswagen', 'Amarok', 80],
  ['Fiat', 'Toro', 60],
  ['Volkswagen', 'T-Cross', 52],
  ['Jeep', 'Compass', 60],
  ['Fiat', 'Strada', 58],
  ['Volkswagen', 'Saveiro', 55],
  ['Fiat', 'Fiorino', 50],
  ['Renault', 'Oroch', 45],
  ['Fiat', 'Mobi', 47],
  ['Renault', 'Kwid', 38],
  ['Chevrolet', 'Onix', 44],
  ['Hyundai', 'HB20', 50],
  ['Fiat', 'Uno', 48],
  ['Volkswagen', 'Polo', 52],
];

const MODELOS_DIESEL = new Set(['Hilux', 'S10', 'Ranger', 'L200 Triton', 'Amarok', 'Toro']);

/** F14: as 6 regras do manual de bloqueios como padrão geral (CONHECIMENTO-CLIENTE.md). */
export const REGRA_PADRAO: typeof regrasAbastecimento.$inferInsert = {
  id: idFixo('7b', 1),
  escopo: 'geral',
  horaInicio: '05:00',
  horaFim: '21:00',
  fusoHorario: 'America/Cuiaba',
  intervaloMinimoMin: 120,
  maxPorDia: 3,
  faixasKmL: {
    etanol: { min: 6, max: 12 },
    gasolina: { min: 9, max: 13 },
    diesel: { min: 5, max: 13 },
  },
  atualizadoPor: 'seed',
  simulado: true,
};

/**
 * Campos novos (combustível, cartão Prime, telefone) preenchidos depois do laço principal,
 * para não mudar a sequência do faker e manter os IDs dos seeds anteriores.
 */
function completarFrota(faker: Faker, dados: DadosSeed) {
  dados.empresas = EMPRESAS_SEED.map(([codigo, nome], i) => ({
    id: idFixo('e1', i + 1),
    codigo,
    nome,
    simulado: true,
  }));
  const amazonia = dados.empresas[0]!.id!;
  for (const f of dados.filiais) f.empresaId = amazonia;
  dados.subunidades = AREAS_SEED.map(([codigo, nome], i) => ({
    id: idFixo('e2', i + 1),
    tipo: 'centro_custo' as const,
    codigo,
    nome,
    simulado: true,
  }));
  for (const v of dados.veiculos) {
    v.combustivel = MODELOS_DIESEL.has(v.modelo) ? 'diesel' : 'flex';
    v.cartaoFinal = faker.string.numeric(4);
    v.cartaoStatus = 'liberado';
  }
  dados.condutores.forEach((c, i) => {
    c.telefone = `556698${String(i + 1).padStart(7, '0')}`;
    c.papel = 'condutor';
  });
}

/** Empresas do grupo (nomes públicos do grupo; dados das planilhas reais NÃO entram aqui). */
export const EMPRESAS_SEED = [
  ['amazonia', 'Amazônia Máquinas'],
  ['araguaia', 'Araguaia'],
  ['tratormaq', 'Tratormáq'],
] as const;

/** Áreas / centros de custo do orçamento (planilha Custo Operacional). */
export const AREAS_SEED = [
  ['adm', 'ADM'],
  ['corporativo', 'Corporativo'],
  ['negocios_digitais', 'Negócios Digitais'],
  ['maquinas', 'Máquinas'],
  ['pecas', 'Peças'],
  ['servicos', 'Serviços'],
] as const;

const MODELOS_CARRO = new Set([
  'T-Cross',
  'Compass',
  'Fiorino',
  'Mobi',
  'Kwid',
  'Onix',
  'HB20',
  'Uno',
  'Polo',
]);

/**
 * Orçamento 2026 SIMULADO de uma unidade (Lucas do Rio Verde): Serviços e Peças, combustível
 * no cartão e locação de automóvel; realizado até outubro.
 */
function gerarOrcamento(faker: Faker, dados: DadosSeed) {
  const filialId = dados.filiais.find((f) => f.cidade === 'Lucas do Rio Verde')!.id!;
  const areas = dados.subunidades.filter((s) => s.codigo === 'servicos' || s.codigo === 'pecas');
  const linhas = [
    ['combustivel_diesel', 'cartao_prime', 9_000],
    ['combustivel_gasolina', 'cartao_prime', 2_500],
    ['locacao_automovel', 'locadora', 18_000],
  ] as const;
  let n = 0;
  for (const area of areas) {
    const peso = area.codigo === 'servicos' ? 1 : 0.35;
    for (const [categoria, origem, base] of linhas) {
      for (let mes = 0; mes < 12; mes++) {
        const previsto = Math.round(base * peso);
        dados.orcamentos.push({
          id: idFixo('e3', ++n),
          empresaId: dados.empresas[0]!.id!,
          filialId,
          centroCustoId: area.id!,
          categoria,
          origem,
          competencia: new Date(Date.UTC(2026, mes, 1, 12)),
          previsto,
          realizado:
            mes < 10 ? Math.round(previsto * faker.number.float({ min: 0.8, max: 1.2 })) : null,
          atualizadoPor: 'seed',
          simulado: true,
        });
      }
    }
  }
}
